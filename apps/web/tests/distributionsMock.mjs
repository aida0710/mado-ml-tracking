// 分布（Distribution）の模擬API。記録は`state.distributions.records`に持ち（契約のDistributionの形）、
// keyの一覧、query、Runの推移、DatasetVersionの分布の一覧と削除に答える。まとめ方はAPIと同じ規則:
// 合計は記録の無い対象を0として足し、平均は記録した対象だけで割る。評価値の合計は422で断る。
// このモジュールを本番のコードがimportすることはない。

/** `combine`がsum/meanで`groupBy`が無いときの、全体で1つのグループのgroupKey（契約と同じ）。 */
const GROUP_ALL = '(all)';
/** 推移のstepの数の既定値（契約のDISTRIBUTION_HISTORY_DEFAULT_STEPS）。 */
const HISTORY_DEFAULT_STEPS = 200;

export function createDistributionState() {
  return { records: [] };
}

const runIdOf = (record) => (record.source.kind === 'run' ? record.source.runId : null);
const versionIdOf = (record) => (record.source.kind === 'dataset_version' ? record.source.datasetVersionId : null);
const sourceIdOf = (record) => runIdOf(record) ?? versionIdOf(record);
const contentOf = (record) =>
  record.kind === 'categorical'
    ? { kind: 'categorical', valueType: record.valueType, categories: record.categories }
    : { kind: 'histogram', edges: record.edges, values: record.values };

/** 選んだ対象のid（要求の順）。検索は分布を記録したRunを一覧の順で返す。 */
function selectedSourceIds(selection, runs, records) {
  if (selection.runIds) return selection.runIds;
  if (selection.datasetVersionIds) return selection.datasetVersionIds;
  const recorded = new Set(records.map(runIdOf).filter(Boolean));
  return runs.filter((run) => recorded.has(run.id)).map((run) => run.id);
}

/** 対象ごとのそのkeyの最新の記録（Runは最大のstep）。 */
function latestRecord(records, sourceId, key) {
  const matching = records.filter((record) => sourceIdOf(record) === sourceId && record.key === key);
  return matching.sort((left, right) => (right.source.step ?? 0) - (left.source.step ?? 0))[0];
}

function keySummaries(selection, runs, records) {
  const sourceIds = new Set(selectedSourceIds(selection, runs, records));
  const summaries = new Map();
  for (const record of records) {
    if (!sourceIds.has(sourceIdOf(record))) continue;
    const id = `${record.key}\n${record.kind}`;
    const summary = summaries.get(id) ?? { key: record.key, kind: record.kind, unit: null, valueType: null, sources: new Set(), maxStep: null };
    summary.sources.add(sourceIdOf(record));
    if (record.source.kind === 'run') summary.maxStep = Math.max(summary.maxStep ?? 0, record.source.step);
    // 単位と値の意味は最新の記録のもの（契約のDistributionKeySummary.unit・valueType）。
    if (!summary.latestTimestamp || record.timestamp >= summary.latestTimestamp) {
      summary.unit = record.unit;
      summary.valueType = record.kind === 'categorical' ? record.valueType : null;
      summary.latestTimestamp = record.timestamp;
    }
    summaries.set(id, summary);
  }
  return [...summaries.values()]
    .sort((left, right) => left.key.localeCompare(right.key) || left.kind.localeCompare(right.kind))
    .map(({ sources, latestTimestamp: _latestTimestamp, ...summary }) => ({ ...summary, sourceCount: sources.size }));
}

function combineCategorical(contents, combine) {
  const labels = [];
  const totals = new Map();
  const counts = new Map();
  for (const content of contents)
    for (const category of content.categories) {
      if (!totals.has(category.label)) labels.push(category.label);
      totals.set(category.label, (totals.get(category.label) ?? 0) + category.value);
      counts.set(category.label, (counts.get(category.label) ?? 0) + 1);
    }
  return labels.map((label) => ({
    label,
    value: combine === 'sum' ? totals.get(label) : totals.get(label) / counts.get(label),
    sourceCount: counts.get(label),
  }));
}

function combineGroup(members, combine, excluded) {
  const first = members[0].content;
  if (first.kind === 'categorical')
    return {
      kind: 'categorical',
      valueType: first.valueType,
      categories: combineCategorical(members.map((member) => member.content), combine),
    };
  const sameEdges = members.filter((member) => {
    const matches = JSON.stringify(member.content.edges) === JSON.stringify(first.edges);
    if (!matches) excluded.push({ sourceId: member.sourceId, reason: 'edges_mismatch' });
    return matches;
  });
  const values = first.values.map((_, index) =>
    sameEdges.reduce((total, member) => total + member.content.values[index], 0),
  );
  return {
    kind: 'histogram',
    edges: first.edges,
    values: combine === 'sum' ? values : values.map((value) => value / sameEdges.length),
    sourceCount: sameEdges.length,
  };
}

function groupKeyOf(run, groupBy) {
  if (!groupBy) return GROUP_ALL;
  if (groupBy.kind === 'experiment') return run?.experimentId ?? '(none)';
  const values = groupBy.kind === 'tag' ? run?.tags : run?.parameters;
  return values?.[groupBy.key] ?? '(none)';
}

function query(body, runs, records) {
  const found = [];
  const excluded = [];
  for (const sourceId of selectedSourceIds(body, runs, records)) {
    const record = latestRecord(records, sourceId, body.key);
    if (!record) excluded.push({ sourceId, reason: 'missing' });
    else found.push({ sourceId, record, content: contentOf(record) });
  }
  const first = found[0];
  const kept = found.filter(({ sourceId, record }) => {
    if (record.kind !== first.record.kind) excluded.push({ sourceId, reason: 'kind_mismatch' });
    else if (record.kind === 'categorical' && record.valueType !== first.record.valueType)
      excluded.push({ sourceId, reason: 'value_type_mismatch' });
    else return true;
    return false;
  });
  const result = {
    key: body.key,
    kind: first?.record.kind ?? null,
    unit: first?.record.unit ?? null,
    unitsDiffer: kept.some(({ record }) => record.unit !== first.record.unit),
    sources: [],
    groups: [],
    excluded,
  };
  if (body.combine === 'none') {
    result.sources = kept.map(({ sourceId, record, content }) => ({
      sourceId,
      step: record.source.step ?? null,
      timestamp: record.timestamp,
      content,
    }));
    return result;
  }
  const groups = new Map();
  for (const member of kept) {
    const groupKey = groupKeyOf(
      runs.find((run) => run.id === member.sourceId),
      body.groupBy,
    );
    groups.set(groupKey, [...(groups.get(groupKey) ?? []), member]);
  }
  result.groups = [...groups.entries()].map(([groupKey, members]) => ({
    groupKey,
    label: groupKey,
    sourceIds: members.map((member) => member.sourceId),
    content: combineGroup(members, body.combine, excluded),
  }));
  return result;
}

function history(runId, key, maxSteps, records) {
  const points = records
    .filter((record) => runIdOf(record) === runId && record.key === key)
    .sort((left, right) => left.source.step - right.source.step);
  const chosen =
    points.length > maxSteps
      ? Array.from({ length: maxSteps }, (_, index) => points[Math.round((index * (points.length - 1)) / (maxSteps - 1))])
      : points;
  return {
    key,
    kind: points[0]?.kind ?? null,
    unit: points.at(-1)?.unit ?? null,
    points: chosen.map((record) => ({ step: record.source.step, timestamp: record.timestamp, content: contentOf(record) })),
    sampled: chosen.length < points.length,
    totalSteps: points.length,
  };
}

/**
 * 分布のAPIの要求なら答え、そうでなければundefined。`parts`は`/projects/:id/`より後のpathの区切り。
 */
export function routeDistributions({ state, runs, request, reply, fulfillEmpty }) {
  const { parts, method, body, searchParams } = request;
  const records = state.distributions.records;
  const [resource, key, subresource] = parts;
  if (resource === 'distributions' && key === 'keys' && method === 'POST')
    return reply({ items: keySummaries(body, runs, records) });
  if (resource === 'distributions' && key === 'query' && method === 'POST') {
    const result = query(body, runs, records);
    const isScoreSum =
      body.combine === 'sum' && result.kind === 'categorical' && result.groups[0]?.content.valueType === 'score';
    if (isScoreSum)
      return reply({ error: 'score distributions cannot be summed', code: 'distribution_not_additive' }, 422);
    return reply(result);
  }
  if (resource === 'runs' && subresource === 'distributions' && parts[3] === 'history' && method === 'GET')
    return reply(
      history(key, searchParams.get('key'), Number(searchParams.get('maxSteps') ?? HISTORY_DEFAULT_STEPS), records),
    );
  if (resource === 'datasets' && subresource === 'versions' && parts[4] === 'distributions') {
    const versionId = parts[3];
    if (method === 'GET')
      return reply({
        items: records
          .filter((record) => versionIdOf(record) === versionId)
          .sort((left, right) => left.key.localeCompare(right.key)),
      });
    if (method === 'DELETE' && parts[5]) {
      state.distributions.records = records.filter((record) => record.id !== parts[5]);
      return fulfillEmpty();
    }
  }
  return undefined;
}
