import type {
  DistributionCategory,
  DistributionPanelSort,
  DistributionValueType,
} from '@mmt/contracts';

// 分布の図が描く棒の組み立て。並べ替え、本数の上限と「その他」、割合、複数の対象の棒、
// ヒストグラムの棒。純粋な関数で、描くのはcomponents/chartsの部品。推移の線はdistributionLines.ts。

/** 1つの図に並べる対象の数。8色のパレットで見分けられ、カテゴリごとの棒が読める太さに収まる数。 */
export const DISTRIBUTION_CHART_MAX_SOURCES = 8;
/** 割合は百分率で持つ。図の軸とツールチップは`%`を付けて読む。 */
const SHARE_PERCENT = 100;

export type DistributionValueMode = 'value' | 'share';

/** 1つの対象の内容。queryとhistoryの応答、DatasetVersionの記録に共通の形。 */
export type DistributionChartContent =
  | {
      kind: 'categorical';
      valueType: DistributionValueType;
      categories: readonly DistributionCategory[];
    }
  | { kind: 'histogram'; edges: readonly number[]; values: readonly number[] };

/** 図が描く1つの対象（Run・DatasetVersion）か、まとめた対象のグループ。 */
export interface DistributionChartSource {
  /** 色を決めるid。Runなら、ページのほかの図と同じ色になるようRunのIDにする。 */
  id: string;
  label: string;
  /** 合計・平均でまとめたもの。凡例の印を太くする。 */
  combined: boolean;
  content: DistributionChartContent;
}

export interface CategoryBarRow {
  /** カテゴリはそのラベル。「その他」は空文字列（ラベルは1文字以上なので重ならない）。 */
  id: string;
  label: string;
  /** 本数の上限を超えたカテゴリをまとめた行。ラベルは画面が付ける。 */
  isOther: boolean;
  /** 「その他」にまとめたカテゴリの数。 */
  foldedCount: number;
  /** 対象ごとの値（対象の順）。その対象がそのカテゴリを記録していなければnull。 */
  values: (number | null)[];
}

export interface CategoricalBarChart {
  kind: 'categorical';
  valueType: DistributionValueType;
  valueMode: DistributionValueMode;
  rows: CategoryBarRow[];
  /** 評価値で、本数の上限を超えて描かなかったカテゴリの数。 */
  omittedCount: number;
  /** 割合を選んだが、評価値は足し合わせないので値で描いた。 */
  isShareUnavailable: boolean;
}

export interface HistogramBarSeries {
  edges: readonly number[];
  values: number[];
}

export interface HistogramBarChart {
  kind: 'histogram';
  valueMode: DistributionValueMode;
  /** 対象ごと（対象の順）。区間は対象ごとに違ってよい。 */
  series: HistogramBarSeries[];
}

export type DistributionBarChart = CategoricalBarChart | HistogramBarChart;

export interface DistributionBarOptions {
  sort: DistributionPanelSort;
  maxCategories: number;
  valueMode: DistributionValueMode;
}

export const sumOf = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
/** `total`に対する割合（百分率）。合計が0なら0。 */
export const toShare = (value: number, total: number) =>
  total > 0 ? (value / total) * SHARE_PERCENT : 0;

/** ラベルの順。数字を含むラベル（`bin-2`と`bin-10`）も読む順に並べる。 */
export const compareCategoryLabels = (left: string, right: string) =>
  left.localeCompare(right, undefined, { numeric: true });

/**
 * 対象の棒。種類は最初の対象に合わせ、違う種類の対象は描かない（APIのqueryも同じ規則で外す）。
 * 対象が無ければnull。
 */
export function buildDistributionBars(
  sources: readonly DistributionChartSource[],
  options: DistributionBarOptions,
): DistributionBarChart | null {
  const first = sources[0]?.content;
  if (!first) return null;
  // 違う種類の対象は空にして、対象の順（凡例と色）と棒の順をそろえたままにする。
  if (first.kind === 'histogram')
    return buildHistogramBars(
      sources.map(({ content }) => (content.kind === 'histogram' ? content : { edges: [], values: [] })),
      options.valueMode,
    );
  return buildCategoricalBars(
    sources.map(({ content }) =>
      content.kind === 'categorical' && content.valueType === first.valueType ? content.categories : [],
    ),
    { ...options, valueType: first.valueType },
  );
}

function buildHistogramBars(
  contents: readonly { edges: readonly number[]; values: readonly number[] }[],
  valueMode: DistributionValueMode,
): HistogramBarChart {
  return {
    kind: 'histogram',
    valueMode,
    series: contents.map(({ edges, values }) => {
      const total = sumOf(values);
      return {
        edges,
        values: valueMode === 'share' ? values.map((value) => toShare(value, total)) : [...values],
      };
    }),
  };
}

interface RankedCategory {
  label: string;
  firstSeen: number;
  values: (number | null)[];
  rank: number;
}

/**
 * カテゴリの順位の値。量は対象の合計、評価値は記録した対象の平均。どちらも図に描く値
 * （割合ならその割合）で比べ、並びが見た目と合うようにする。
 */
function rankOf(values: readonly (number | null)[], valueType: DistributionValueType): number {
  const present = values.filter((value): value is number => value !== null);
  const total = sumOf(present);
  return valueType === 'amount' ? total : total / Math.max(1, present.length);
}

function compareRanked(sort: DistributionPanelSort) {
  return (left: RankedCategory, right: RankedCategory) => {
    const order =
      sort === 'label'
        ? compareCategoryLabels(left.label, right.label)
        : sort === 'value_desc'
          ? right.rank - left.rank
          : left.rank - right.rank;
    return order || left.firstSeen - right.firstSeen;
  };
}

function buildCategoricalBars(
  categoriesBySource: readonly (readonly DistributionCategory[])[],
  options: DistributionBarOptions & { valueType: DistributionValueType },
): CategoricalBarChart {
  const isShareUnavailable = options.valueType === 'score' && options.valueMode === 'share';
  const valueMode: DistributionValueMode = isShareUnavailable ? 'value' : options.valueMode;
  const ranked = new Map<string, RankedCategory>();
  categoriesBySource.forEach((categories, sourceIndex) => {
    const total = sumOf(categories.map((category) => category.value));
    for (const category of categories) {
      const entry = ranked.get(category.label) ?? {
        label: category.label,
        firstSeen: ranked.size,
        values: categoriesBySource.map(() => null),
        rank: 0,
      };
      entry.values[sourceIndex] =
        valueMode === 'share' ? toShare(category.value, total) : category.value;
      ranked.set(category.label, entry);
    }
  });
  for (const entry of ranked.values()) entry.rank = rankOf(entry.values, options.valueType);
  const ordered = [...ranked.values()].sort(compareRanked(options.sort));
  const shown = ordered.slice(0, options.maxCategories);
  const rest = ordered.slice(options.maxCategories);
  const rows: CategoryBarRow[] = shown.map((entry) => ({
    id: entry.label,
    label: entry.label,
    isOther: false,
    foldedCount: 0,
    values: entry.values,
  }));
  const isAmount = options.valueType === 'amount';
  if (isAmount && rest.length)
    rows.push({
      id: '',
      label: '',
      isOther: true,
      foldedCount: rest.length,
      values: categoriesBySource.map((_, sourceIndex) => sumPresent(rest.map((entry) => entry.values[sourceIndex]!))),
    });
  return {
    kind: 'categorical',
    valueType: options.valueType,
    valueMode,
    rows,
    omittedCount: isAmount ? 0 : rest.length,
    isShareUnavailable,
  };
}

/** 記録のある値の合計。どれも記録が無ければnull。 */
function sumPresent(values: readonly (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length ? sumOf(present) : null;
}

/** 描く値の最大。どの値も0以下（記録が無いか全部0）なら0。 */
export function maxBarValue(chart: DistributionBarChart, visibleSourceIndexes: ReadonlySet<number>): number {
  const values =
    chart.kind === 'categorical'
      ? chart.rows.flatMap((row) => row.values.filter((_, index) => visibleSourceIndexes.has(index)))
      : chart.series.filter((_, index) => visibleSourceIndexes.has(index)).flatMap((series) => series.values);
  return Math.max(0, ...values.filter((value): value is number => value !== null));
}
