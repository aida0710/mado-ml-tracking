import type { DistributionHistoryPoint } from '@mmt/contracts';
import type { MetricsChartSeries } from '../components/charts/chartProps';
import { sumOf, toShare, type DistributionValueMode } from './distributionBars';

// 分布のカテゴリごとの推移（display: lines）の線。図はメトリクスの線と同じMetricsChartで描く。

/** 推移の線のid。カテゴリのラベルと重ならないよう接頭辞を付ける。 */
export const categoryLineId = (label: string) => `category:${label}`;
export const OTHER_CATEGORY_LINE_ID = 'category-other';

export interface CategoryLineChart {
  series: MetricsChartSeries[];
  valueMode: DistributionValueMode;
  omittedCount: number;
  isShareUnavailable: boolean;
}

/**
 * 1つのRunの記録（step順）から、カテゴリごとに1本の線。最新のstepの値の大きい順に
 * `maxCategories`本を描き、量なら残りを「その他」の1本にまとめる。量で記録の無いstepは0、
 * 評価値は記録の無いstepに点を置かない。ヒストグラムや記録の無いときはnull。
 */
export function buildCategoryLines(
  points: readonly DistributionHistoryPoint[],
  options: {
    maxCategories: number;
    valueMode: DistributionValueMode;
    xAxis: 'step' | 'wall_time';
    /** 「その他」の線の名前。まとめたカテゴリの数を受け取る。 */
    otherLabel: (foldedCount: number) => string;
  },
): CategoryLineChart | null {
  const latest = points.at(-1)?.content;
  if (!latest || latest.kind !== 'categorical') return null;
  const valueType = latest.valueType;
  const isShareUnavailable = valueType === 'score' && options.valueMode === 'share';
  const valueMode: DistributionValueMode = isShareUnavailable ? 'value' : options.valueMode;
  const latestValues = new Map(latest.categories.map((category) => [category.label, category.value]));
  const labels: string[] = [];
  for (const point of points)
    if (point.content.kind === 'categorical')
      for (const category of point.content.categories)
        if (!labels.includes(category.label)) labels.push(category.label);
  // 最新のstepに無いカテゴリは、最新のものの後ろに最初に現れた順で並べる。
  const ordered = [...labels].sort(
    (left, right) =>
      (latestValues.get(right) ?? Number.NEGATIVE_INFINITY) -
        (latestValues.get(left) ?? Number.NEGATIVE_INFINITY) || labels.indexOf(left) - labels.indexOf(right),
  );
  const shown = ordered.slice(0, options.maxCategories);
  const rest = new Set(ordered.slice(options.maxCategories));
  const isAmount = valueType === 'amount';
  const steps = points.flatMap((point) =>
    point.content.kind === 'categorical' && point.content.valueType === valueType
      ? [
          {
            x: options.xAxis === 'step' ? point.step : Date.parse(point.timestamp),
            categories: new Map(point.content.categories.map((category) => [category.label, category.value])),
            total: sumOf(point.content.categories.map((category) => category.value)),
          },
        ]
      : [],
  );
  const scale = (value: number, total: number) => (valueMode === 'share' ? toShare(value, total) : value);
  const series: MetricsChartSeries[] = shown.map((label) => ({
    id: categoryLineId(label),
    label,
    kind: 'run',
    points: steps.flatMap(({ x, categories, total }) => {
      const value = categories.get(label);
      if (value === undefined) return isAmount ? [{ x, value: 0 }] : [];
      return [{ x, value: scale(value, total) }];
    }),
  }));
  if (isAmount && rest.size)
    series.push({
      id: OTHER_CATEGORY_LINE_ID,
      label: options.otherLabel(rest.size),
      kind: 'run',
      points: steps.map(({ x, categories, total }) => ({
        x,
        value: scale(sumOf([...categories].flatMap(([label, value]) => (rest.has(label) ? [value] : []))), total),
      })),
    });
  return { series, valueMode, omittedCount: isAmount ? 0 : rest.size, isShareUnavailable };
}
