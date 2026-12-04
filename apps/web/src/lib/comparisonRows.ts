import {
  RUN_COMPARISON_MAX_RUNS,
  RUN_COMPARISON_MIN_RUNS,
  type ComparedDatasetVersion,
  type ComparedModelVersion,
  type RunComparison,
  type RunComparisonNamespace,
  type RunComparisonValue,
} from '@mmt/contracts';
import { displayDatasetVersionName, NO_RUN_NAMES, type RunNames } from './datasetVersionLabel';
import { formatValue } from './format';
import { formatMetricNumber } from './metricNumberFormat';
import { isReservedRunTagKey } from './reservedRunTags';
import { isSystemMetricKey } from './systemMetricKeys';
import { formatList } from '../i18n/textJoining';

// APIのCSVと同じ`名前@バージョン`の形。画面とダウンロードしたファイルで、バージョンの呼び方をそろえる。
// `run-<Run id>`と名付けたデータセットのバージョンだけは、画面ではRunの名前で呼ぶ（CSVは保存した名前）。
export const modelVersionLabel = (version: ComparedModelVersion) =>
  `${version.modelName}@${version.version}`;
export const comparedDatasetVersionLabel = (version: ComparedDatasetVersion, runNames: RunNames = NO_RUN_NAMES) =>
  `${version.namespace ? `${version.namespace}/` : ''}${version.name}@${displayDatasetVersionName(version.version, runNames)}`;

/**
 * 表の行のまとまり。システムメトリクス（`system.*`）は学習の結果でなくマシンの様子、内部のタグ
 * （`mmt.*`・`automation.*`）はサーバーが付けたものなので、それぞれ別のまとまりにする。
 */
export type ComparisonRowGroup =
  | 'modelVersion'
  | 'datasetVersions'
  | RunComparisonNamespace
  | 'systemMetrics'
  | 'internalTags';

/** 既定で畳んでおくまとまり。比べたい差の行を先に読めるよう、開くまで行を出さない。 */
export const COLLAPSIBLE_ROW_GROUPS = ['systemMetrics', 'internalTags'] as const;
export type CollapsibleRowGroup = (typeof COLLAPSIBLE_ROW_GROUPS)[number];

// 表に並べる順。畳むまとまりは、それぞれの仲間（メトリクス・タグ）のすぐ後ろに置く。
const ROW_GROUP_ORDER: readonly ComparisonRowGroup[] = [
  'modelVersion',
  'datasetVersions',
  'params',
  'metrics',
  'systemMetrics',
  'tags',
  'internalTags',
];

export interface ComparisonCellDelta {
  delta: number | null;
  relativeDelta: number | null;
}

/** 表の1行。項目と、比べる順に並べたRunごとのセル。 */
export interface ComparisonTableRow {
  id: string;
  group: ComparisonRowGroup;
  /** パラメータ、メトリクス、タグのキー。グループ名をラベルにする参照の行では空。 */
  key: string;
  values: RunComparisonValue[];
  /** 基準Runを選んだとき、メトリクスの行にだけある。 */
  deltas?: ComparisonCellDelta[];
  differs: boolean;
}

/** URLのパラメータ`runs`にあるRunのID。重複を除き、順は保つ。 */
export function parseComparedRunIds(parameter: string | null): string[] {
  return [...new Set((parameter ?? '').split(',').filter(Boolean))];
}

export const isComparableRunCount = (count: number) =>
  count >= RUN_COMPARISON_MIN_RUNS && count <= RUN_COMPARISON_MAX_RUNS;

/** 基準Runは、比べているRunの1つである間だけ保つ。 */
export function chooseBaselineRunId(runIds: string[], parameter: string | null): string | null {
  return parameter && runIds.includes(parameter) ? parameter : null;
}

// キーが無いことはどの値とも異なるので、nullも値と同じように比較に加える。
export const valuesDiffer = (values: readonly (RunComparisonValue | readonly string[])[]) =>
  new Set(values.map((value) => JSON.stringify(value))).size > 1;

/**
 * 参照の行。差は表示の名前でなくidで比べる。表示の名前（Runの名前で呼ぶバージョンなど）は、
 * 別のものでも同じになりうるため。
 */
function referenceRow({
  group,
  values,
  referencedIds,
}: {
  group: 'modelVersion' | 'datasetVersions';
  values: (string | null)[];
  referencedIds: (readonly string[] | string | null)[];
}): ComparisonTableRow {
  return { id: group, group, key: '', values, differs: valuesDiffer(referencedIds) };
}

/**
 * 比較表のセル。メトリクスの数値は、差が見える有効数字6桁に丸め、1つの行が同じように読める
 * ようにする。パラメータとタグは記録されたとおりに出す。
 */
export function formatComparisonValue(
  row: Pick<ComparisonTableRow, 'group' | 'key'>,
  value: RunComparisonValue,
): string {
  const isMetric = row.group === 'metrics' || row.group === 'systemMetrics';
  return isMetric && typeof value === 'number' ? formatMetricNumber(row.key, value) : formatValue(value);
}

function rowGroupOf(namespace: RunComparisonNamespace, key: string): ComparisonRowGroup {
  if (namespace === 'metrics' && isSystemMetricKey(key)) return 'systemMetrics';
  if (namespace === 'tags' && isReservedRunTagKey(key)) return 'internalTags';
  return namespace;
}

/**
 * 比較表の行。各Runが使ったModelVersionと評価用のDatasetVersion、続いてパラメータ、メトリクス、
 * システムメトリクス、タグ、内部のタグ。まとまりの中はAPIが並べた順（名前の順）を保つ。
 * `runNames`は、`run-<Run id>`と名付けたデータセットのバージョンを呼ぶRunの名前。
 */
export function buildComparisonTableRows(
  comparison: RunComparison,
  runNames: RunNames = NO_RUN_NAMES,
): ComparisonTableRow[] {
  const modelVersions = new Map(comparison.modelVersions.map((version) => [version.id, version]));
  const datasetVersions = new Map(
    comparison.datasetVersions.map((version) => [version.id, version]),
  );
  const modelVersionCells = comparison.runs.map((run) => {
    if (!run.modelVersionId) return null;
    const version = modelVersions.get(run.modelVersionId);
    return version ? modelVersionLabel(version) : run.modelVersionId;
  });
  const datasetVersionCells = comparison.runs.map((run) =>
    run.inputDatasetVersionIds.length
      ? formatList(
          run.inputDatasetVersionIds.map((id) => {
            const version = datasetVersions.get(id);
            return version ? comparedDatasetVersionLabel(version, runNames) : id;
          }),
        )
      : null,
  );
  const rows: ComparisonTableRow[] = [
    referenceRow({
      group: 'modelVersion',
      values: modelVersionCells,
      referencedIds: comparison.runs.map((run) => run.modelVersionId),
    }),
    referenceRow({
      group: 'datasetVersions',
      values: datasetVersionCells,
      referencedIds: comparison.runs.map((run) => run.inputDatasetVersionIds),
    }),
    ...comparison.rows.map((row) => ({
      id: `${row.namespace}.${row.key}`,
      group: rowGroupOf(row.namespace, row.key),
      key: row.key,
      values: row.values,
      ...(row.deltaFromBaseline
        ? {
            deltas: row.deltaFromBaseline.map((delta, index) => ({
              delta,
              relativeDelta: row.relativeDeltaFromBaseline?.[index] ?? null,
            })),
          }
        : {}),
      differs: valuesDiffer(row.values),
    })),
  ];
  // sortは安定なので、まとまりの中の順は変わらない。
  return rows.sort((left, right) => ROW_GROUP_ORDER.indexOf(left.group) - ROW_GROUP_ORDER.indexOf(right.group));
}

export function filterComparisonRows(
  rows: ComparisonTableRow[],
  onlyDifferences: boolean,
): ComparisonTableRow[] {
  return onlyDifferences ? rows.filter((row) => row.differs) : rows;
}

/** 表の区切り。畳むまとまりは1つの区切りにし、ほかの続く行は畳まない区切りにまとめる。 */
export interface ComparisonTableSection {
  /** 畳むまとまりならその名前、いつも開いている行ならnull。 */
  collapsibleGroup: CollapsibleRowGroup | null;
  rows: ComparisonTableRow[];
}

const isCollapsibleGroup = (group: ComparisonRowGroup): group is CollapsibleRowGroup =>
  (COLLAPSIBLE_ROW_GROUPS as readonly ComparisonRowGroup[]).includes(group);

/** 並べた行を、表に描く順の区切りに分ける。行の無い区切りは作らない。 */
export function sectionComparisonRows(rows: ComparisonTableRow[]): ComparisonTableSection[] {
  const sections: ComparisonTableSection[] = [];
  for (const row of rows) {
    const collapsibleGroup = isCollapsibleGroup(row.group) ? row.group : null;
    const last = sections.at(-1);
    if (last && last.collapsibleGroup === collapsibleGroup) last.rows.push(row);
    else sections.push({ collapsibleGroup, rows: [row] });
  }
  return sections;
}
