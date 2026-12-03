import { describe, expect, it } from 'vitest';
import type { DistributionCategory, DistributionValueType } from '@mmt/contracts';
import {
  buildDistributionBars,
  maxBarValue,
  type CategoricalBarChart,
  type DistributionBarOptions,
  type DistributionChartSource,
  type HistogramBarChart,
} from './distributionBars';

const categorical = (
  id: string,
  categories: Record<string, number>,
  valueType: DistributionValueType = 'amount',
): DistributionChartSource => ({
  id,
  label: id,
  combined: false,
  content: {
    kind: 'categorical',
    valueType,
    categories: Object.entries(categories).map(([label, value]): DistributionCategory => ({ label, value })),
  },
});
const histogram = (id: string, edges: number[], values: number[]): DistributionChartSource => ({
  id,
  label: id,
  combined: false,
  content: { kind: 'histogram', edges, values },
});
const options = (changes: Partial<DistributionBarOptions> = {}): DistributionBarOptions => ({
  sort: 'value_desc',
  maxCategories: 20,
  valueMode: 'value',
  ...changes,
});
const bars = (sources: DistributionChartSource[], changes?: Partial<DistributionBarOptions>) =>
  buildDistributionBars(sources, options(changes)) as CategoricalBarChart;
const rowsOf = (chart: CategoricalBarChart) => chart.rows.map((row) => [row.label, row.values]);

describe('buildDistributionBars', () => {
  it('対象が無ければ何も描かない', () => {
    expect(buildDistributionBars([], options())).toBeNull();
  });

  it('値の大きい順に並べ、同じ値は記録した順を保つ', () => {
    const chart = bars([categorical('a', { en: 5, ja: 9, fr: 5 })]);
    expect(rowsOf(chart)).toEqual([
      ['ja', [9]],
      ['en', [5]],
      ['fr', [5]],
    ]);
  });

  it('ラベル順は数字を含むラベルも読む順に並べる', () => {
    const chart = bars([categorical('a', { 'bin-10': 1, 'bin-2': 1, 'bin-1': 1 })], { sort: 'label' });
    expect(chart.rows.map((row) => row.label)).toEqual(['bin-1', 'bin-2', 'bin-10']);
  });

  it('量は本数を超えたカテゴリを対象ごとの合計で「その他」の1行にまとめる', () => {
    const chart = bars(
      [categorical('a', { ja: 9, en: 5, fr: 2, de: 1 }), categorical('b', { ja: 1, de: 4 })],
      { maxCategories: 2 },
    );
    expect(chart.rows.map((row) => [row.isOther, row.foldedCount, row.values])).toEqual([
      [false, 0, [9, 1]],
      [false, 0, [5, null]],
      [true, 2, [3, 4]],
    ]);
    expect(chart.omittedCount).toBe(0);
  });

  it('評価値は本数を超えたカテゴリを「その他」にせず、省いた数を返す', () => {
    const chart = bars([categorical('a', { ja: 0.1, en: 0.3, fr: 0.2 }, 'score')], { maxCategories: 2 });
    expect(rowsOf(chart)).toEqual([
      ['en', [0.3]],
      ['fr', [0.2]],
    ]);
    expect(chart.omittedCount).toBe(1);
  });

  it('評価値の割合は描かず、値のまま描いたことを返す', () => {
    const chart = bars([categorical('a', { ja: 0.1, en: 0.3 }, 'score')], { valueMode: 'share' });
    expect(chart).toMatchObject({ valueMode: 'value', isShareUnavailable: true });
    expect(rowsOf(chart)).toEqual([
      ['en', [0.3]],
      ['ja', [0.1]],
    ]);
  });

  it('割合は対象ごとの合計に対する百分率で、合計が0の対象は0にする', () => {
    const chart = bars([categorical('a', { ja: 3, en: 1 }), categorical('b', { ja: 0, en: 0 })], {
      valueMode: 'share',
    });
    expect(rowsOf(chart)).toEqual([
      ['ja', [75, 0]],
      ['en', [25, 0]],
    ]);
  });

  it('量の並びは対象の合計、評価値の並びは記録した対象の平均で決める', () => {
    const amount = bars([categorical('a', { ja: 4, en: 3 }), categorical('b', { en: 3 })]);
    expect(amount.rows.map((row) => row.label)).toEqual(['en', 'ja']);
    const score = bars([
      categorical('a', { ja: 0.4, en: 0.3 }, 'score'),
      categorical('b', { en: 0.3 }, 'score'),
    ]);
    expect(score.rows.map((row) => row.label)).toEqual(['ja', 'en']);
  });

  it('最初の対象と値の意味が違う対象は描かない', () => {
    const chart = bars([categorical('a', { ja: 1 }), categorical('b', { ja: 0.5 }, 'score')]);
    expect(rowsOf(chart)).toEqual([['ja', [1, null]]]);
  });

  it('ヒストグラムは対象の順をそろえ、割合は対象ごとの合計に対する百分率にする', () => {
    const chart = buildDistributionBars(
      [histogram('a', [0, 1, 2], [1, 3]), categorical('b', { ja: 1 }), histogram('c', [0, 5], [2])],
      options({ valueMode: 'share' }),
    ) as HistogramBarChart;
    expect(chart.series).toEqual([
      { edges: [0, 1, 2], values: [25, 75] },
      { edges: [], values: [] },
      { edges: [0, 5], values: [100] },
    ]);
  });
});

describe('maxBarValue', () => {
  it('見えている対象の値の最大で、すべて0なら0', () => {
    const chart = bars([categorical('a', { ja: 9 }), categorical('b', { ja: 2, en: 4 })]);
    expect(maxBarValue(chart, new Set([0, 1]))).toBe(9);
    expect(maxBarValue(chart, new Set([1]))).toBe(4);
    expect(maxBarValue(bars([categorical('a', { ja: 0 })]), new Set([0]))).toBe(0);
  });
});
