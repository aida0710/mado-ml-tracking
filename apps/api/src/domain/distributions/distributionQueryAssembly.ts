import type {
  CombinedDistributionContent,
  DistributionCombine,
  DistributionContent,
  DistributionExclusionReason,
  DistributionQueryGroup,
  DistributionQueryResult,
} from '@mmt/contracts';
import {
  combineCategories,
  combineHistograms,
  haveSameEdges,
  type DistributionAggregation,
} from './distributionCombination.js';
import { distributionNotAdditive } from './distributionErrors.js';

/** 1つの対象（Run・DatasetVersion）から読んだ、要求のkeyの記録。 */
export interface SourceDistributionRecord {
  sourceId: string;
  /** Runのstep。DatasetVersionはnull。 */
  step: number | null;
  timestamp: string;
  unit: string | null;
  content: DistributionContent;
}

/** まとめる対象の組。groupByが無ければ全体で1つ。 */
export interface DistributionSourceGroup {
  groupKey: string;
  label: string;
  sourceIds: readonly string[];
}

export interface DistributionQueryAssemblyInput {
  key: string;
  /** 要求の順。 */
  sourceIds: readonly string[];
  records: ReadonlyMap<string, SourceDistributionRecord>;
  combine: DistributionCombine;
  /** `combine`がsum/meanのときに使う。中の対象は要求の順。 */
  groups: readonly DistributionSourceGroup[];
}

/** 最初に見つかった記録と比べられないなら、その理由。カテゴリは値の意味も同じでなければならない。 */
function comparisonMismatch(
  reference: DistributionContent,
  content: DistributionContent,
): DistributionExclusionReason | null {
  if (reference.kind !== content.kind) return 'kind_mismatch';
  if (
    reference.kind === 'categorical' &&
    content.kind === 'categorical' &&
    reference.valueType !== content.valueType
  )
    return 'value_type_mismatch';
  return null;
}

/**
 * グループの中の記録をまとめる。ヒストグラムはグループの最初の記録と区間が同じものだけを使い、
 * 違うものは`edges_mismatch`として`excluded`へ入れる。使える記録が無ければnull。
 */
function combineGroup(
  members: readonly SourceDistributionRecord[],
  aggregation: DistributionAggregation,
  excluded: Map<string, DistributionExclusionReason>,
): { included: SourceDistributionRecord[]; content: CombinedDistributionContent } | null {
  const [first] = members;
  if (!first) return null;
  if (first.content.kind === 'categorical') {
    const categories = combineCategories(
      members.flatMap(({ content }) => (content.kind === 'categorical' ? [content] : [])),
      aggregation,
    );
    return {
      included: [...members],
      content: { kind: 'categorical', valueType: first.content.valueType, categories },
    };
  }
  const { edges } = first.content;
  const included = members.filter(({ sourceId, content }) => {
    const sameEdges = content.kind === 'histogram' && haveSameEdges(edges, content.edges);
    if (!sameEdges) excluded.set(sourceId, 'edges_mismatch');
    return sameEdges;
  });
  return {
    included,
    content: {
      kind: 'histogram',
      ...combineHistograms(
        included.flatMap(({ content }) => (content.kind === 'histogram' ? [content] : [])),
        aggregation,
      ),
    },
  };
}

/**
 * 対象ごとの記録から`POST /distributions/query`の結果を組み立てる。種類（と値の意味）は要求の順で
 * 最初に見つかった記録に合わせ、合わない対象・記録の無い対象は`excluded`に入れる。合計・平均では、
 * 使える記録の無いグループは返さない。評価値（score）の合計は422 distribution_not_additive。
 */
export function assembleDistributionQuery(
  input: DistributionQueryAssemblyInput,
): DistributionQueryResult {
  const excluded = new Map<string, DistributionExclusionReason>();
  const comparable: SourceDistributionRecord[] = [];
  let reference: SourceDistributionRecord | undefined;
  for (const sourceId of input.sourceIds) {
    const record = input.records.get(sourceId);
    if (!record) {
      excluded.set(sourceId, 'missing');
      continue;
    }
    reference ??= record;
    const mismatch = comparisonMismatch(reference.content, record.content);
    if (mismatch) excluded.set(sourceId, mismatch);
    else comparable.push(record);
  }
  let included: SourceDistributionRecord[] = comparable;
  let groups: DistributionQueryGroup[] = [];
  const aggregation = input.combine === 'none' ? null : input.combine;
  if (reference && aggregation) {
    const referenceContent = reference.content;
    if (
      aggregation === 'sum' &&
      referenceContent.kind === 'categorical' &&
      referenceContent.valueType === 'score'
    )
      throw distributionNotAdditive();
    const comparableBySource = new Map(comparable.map((record) => [record.sourceId, record]));
    included = [];
    groups = input.groups.flatMap((group) => {
      const members = group.sourceIds.flatMap((sourceId) => comparableBySource.get(sourceId) ?? []);
      const combined = combineGroup(members, aggregation, excluded);
      if (!combined?.included.length) return [];
      included.push(...combined.included);
      return [
        {
          groupKey: group.groupKey,
          label: group.label,
          sourceIds: combined.included.map((member) => member.sourceId),
          content: combined.content,
        },
      ];
    });
  }
  return {
    key: input.key,
    kind: reference?.content.kind ?? null,
    unit: reference?.unit ?? null,
    unitsDiffer: included.some((record) => record.unit !== reference?.unit),
    sources:
      input.combine === 'none'
        ? comparable.map(({ sourceId, step, timestamp, content }) => ({
            sourceId,
            step,
            timestamp,
            content,
          }))
        : [],
    groups,
    excluded: input.sourceIds.flatMap((sourceId) => {
      const reason = excluded.get(sourceId);
      return reason ? [{ sourceId, reason }] : [];
    }),
  };
}
