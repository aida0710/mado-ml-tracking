import { describe, expect, it } from 'vitest';
import type { Run, RunComparison } from '@mmt/contracts';
import {
  buildComparisonTableRows,
  chooseBaselineRunId,
  filterComparisonRows,
  formatComparisonValue,
  isComparableRunCount,
  parseComparedRunIds,
  sectionComparisonRows,
} from './comparisonRows';

function run(id: string, overrides: Partial<Run> = {}): Run {
  return {
    id,
    projectId: 'p',
    experimentId: 'e',
    name: `run-${id}`,
    kind: 'evaluation',
    status: 'finished',
    parameters: {},
    tags: {},
    latestMetrics: {},
    modelVersionId: null,
    codeVersionId: null,
    inputDatasetVersionIds: [],
    upstreamDatasetVersionIds: [],
    outputDatasetVersionIds: [],
    outputModelVersionIds: [],
    parentRunId: null,
    environment: {},
    createdBy: 'u',
    createdByName: '研究者',
    createdAt: '2026-10-08T00:00:00.000Z',
    startedAt: null,
    endedAt: null,
    error: null,
    ...overrides,
  };
}

const comparison: RunComparison = {
  runs: [
    run('a', { modelVersionId: 'mv1', inputDatasetVersionIds: ['dv1'] }),
    run('b', { modelVersionId: 'mv2', inputDatasetVersionIds: ['dv1'] }),
  ],
  baselineRunId: 'b',
  modelVersions: [
    { id: 'mv1', modelId: 'm', modelName: 'asr', version: '1' },
    { id: 'mv2', modelId: 'm', modelName: 'asr', version: '2' },
  ],
  datasetVersions: [
    {
      id: 'dv1',
      datasetId: 'd',
      namespace: 'speech',
      name: 'eval',
      version: 'v1',
      digest: 'x',
    },
  ],
  rows: [
    { namespace: 'params', key: 'lr', values: [0.1, 0.1] },
    {
      namespace: 'metrics',
      key: 'wer',
      values: [0.15, 0.2],
      deltaFromBaseline: [-0.05, 0],
      relativeDeltaFromBaseline: [-0.25, 0],
    },
    { namespace: 'tags', key: 'team', values: ['asr', null] },
  ],
  history: [
    {
      runId: 'a',
      key: 'wer',
      points: [{ x: 1, step: 1, value: 0.3, min: 0.3, max: 0.3, count: 1 }],
      sampled: false,
      totalPoints: 1,
      nanCount: 0,
      droppedPoints: 0,
    },
  ],
};

describe('比較表の行', () => {
  it('モデルバージョンと評価データセットバージョンの行を先頭に置き、APIの行順と差分を保つ', () => {
    const rows = buildComparisonTableRows(comparison);
    expect(rows.map((row) => row.id)).toEqual([
      'modelVersion',
      'datasetVersions',
      'params.lr',
      'metrics.wer',
      'tags.team',
    ]);
    expect(rows[0]!.values).toEqual(['asr@1', 'asr@2']);
    expect(rows[1]!.values).toEqual(['speech/eval@v1', 'speech/eval@v1']);
    expect(rows[3]!.deltas).toEqual([
      { delta: -0.05, relativeDelta: -0.25 },
      { delta: 0, relativeDelta: 0 },
    ]);
    expect(rows[2]!.deltas).toBeUndefined();
  });

  it('「差のある行だけ」は全Runで同じ値の行を除き、値の欠けたRunは差として扱う', () => {
    const rows = buildComparisonTableRows(comparison);
    expect(filterComparisonRows(rows, true).map((row) => row.id)).toEqual([
      'modelVersion',
      'metrics.wer',
      'tags.team',
    ]);
    expect(filterComparisonRows(rows, false)).toHaveLength(rows.length);
  });
});

describe('推論の出力を評価データセットにした比較', () => {
  const inferenceRunIds = ['873a0928-6e2d-4288-9ee6-d8fcecc1e58e', 'a422fc09-73e1-4849-954a-18d7cf4fa1c0'];
  const outputs: RunComparison = {
    ...comparison,
    runs: [
      run('a', { modelVersionId: 'mv1', inputDatasetVersionIds: ['out1'] }),
      run('b', { modelVersionId: 'mv1', inputDatasetVersionIds: ['out2'] }),
    ],
    datasetVersions: inferenceRunIds.map((runId, index) => ({
      id: `out${index + 1}`,
      datasetId: 'outputs',
      namespace: 'voice',
      name: '推論出力の音声',
      version: `run-${runId}`,
      digest: 'x',
    })),
    rows: [],
  };

  it('run-<Run id>のバージョンは、それを作ったRunの名前で呼ぶ', () => {
    const runNames = new Map([
      [inferenceRunIds[0]!, '登録時に推論: 1'],
      [inferenceRunIds[1]!, '登録時に推論: 2'],
    ]);
    const [, datasetRow] = buildComparisonTableRows(outputs, runNames);
    expect(datasetRow!.values).toEqual(['voice/推論出力の音声@Run「登録時に推論: 1」', 'voice/推論出力の音声@Run「登録時に推論: 2」']);
  });

  it('Runの名前が同じでも、別のバージョンなら差のある行として残す', () => {
    const sameName = new Map(inferenceRunIds.map((runId) => [runId, '登録時に推論']));
    const [, datasetRow] = buildComparisonTableRows(outputs, sameName);
    expect(datasetRow!.values[0]).toBe(datasetRow!.values[1]);
    expect(datasetRow!.differs).toBe(true);
  });
});

describe('システムメトリクスと内部のタグのまとまり', () => {
  const withMachineRows: RunComparison = {
    ...comparison,
    baselineRunId: null,
    rows: [
      { namespace: 'params', key: 'lr', values: [0.1, 0.2] },
      { namespace: 'metrics', key: 'system.cpu.percent', values: [10, 20] },
      { namespace: 'metrics', key: 'val_loss', values: [0.3, 0.2] },
      { namespace: 'metrics', key: 'wer', values: [0.15, 0.2] },
      { namespace: 'tags', key: 'mmt.sweepId', values: ['s', 's'] },
      { namespace: 'tags', key: 'team', values: ['asr', null] },
    ],
  };

  it('system.*のメトリクスは学習のメトリクスの後ろ、mmt.のタグはタグの後ろにまとまる', () => {
    const rows = buildComparisonTableRows(withMachineRows);
    expect(rows.map((row) => [row.id, row.group])).toEqual([
      ['modelVersion', 'modelVersion'],
      ['datasetVersions', 'datasetVersions'],
      ['params.lr', 'params'],
      ['metrics.val_loss', 'metrics'],
      ['metrics.wer', 'metrics'],
      ['metrics.system.cpu.percent', 'systemMetrics'],
      ['tags.team', 'tags'],
      ['tags.mmt.sweepId', 'internalTags'],
    ]);
  });

  it('畳むまとまりはそれぞれ1つの区切りになり、間の行は開いた区切りになる', () => {
    const sections = sectionComparisonRows(buildComparisonTableRows(withMachineRows));
    expect(sections.map((section) => [section.collapsibleGroup, section.rows.length])).toEqual([
      [null, 5],
      ['systemMetrics', 1],
      [null, 1],
      ['internalTags', 1],
    ]);
  });

  it('システムメトリクスのバイト数は2進の単位で書く', () => {
    expect(formatComparisonValue({ group: 'systemMetrics', key: 'system.disk.used_bytes' }, 13_600_000_000)).toBe(
      formatComparisonValue({ group: 'metrics', key: 'system.disk.used_bytes' }, 13_600_000_000),
    );
    expect(formatComparisonValue({ group: 'systemMetrics', key: 'system.disk.used_bytes' }, 13_600_000_000)).toMatch(/GiB/);
  });
});

describe('比較表のセルの表記', () => {
  it('metricの数値は差の列と同じ6桁に丸め、paramとtagは記録どおりに出す', () => {
    expect(formatComparisonValue({ group: 'metrics', key: 'val_loss' }, 0.9209516501760575)).toBe('0.920952');
    expect(formatComparisonValue({ group: 'metrics', key: 'tokens' }, 24503275520)).toBe('24,503,300,000');
    expect(formatComparisonValue({ group: 'params', key: 'lr' }, 0.9209516501760575)).toBe('0.9209516501760575');
    expect(formatComparisonValue({ group: 'metrics', key: 'val_loss' }, null)).toBe('—');
    expect(formatComparisonValue({ group: 'metrics', key: 'val_loss' }, 'NaN')).toBe('NaN');
  });
});

describe('URLの比較条件', () => {
  it('runsは空要素と重複を除いて順を保ち、件数は2〜50件だけ比較できる', () => {
    expect(parseComparedRunIds('b,a,,b')).toEqual(['b', 'a']);
    expect(parseComparedRunIds(null)).toEqual([]);
    expect(isComparableRunCount(1)).toBe(false);
    expect(isComparableRunCount(2)).toBe(true);
    expect(isComparableRunCount(51)).toBe(false);
  });

  it('比較対象に無い基準Runは使わない', () => {
    expect(chooseBaselineRunId(['a', 'b'], 'b')).toBe('b');
    expect(chooseBaselineRunId(['a', 'b'], 'c')).toBeNull();
    expect(chooseBaselineRunId(['a', 'b'], null)).toBeNull();
  });
});
