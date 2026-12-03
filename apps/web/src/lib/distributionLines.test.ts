import { describe, expect, it } from 'vitest';
import type { DistributionHistoryPoint, DistributionValueType } from '@mmt/contracts';
import { buildCategoryLines, categoryLineId, OTHER_CATEGORY_LINE_ID } from './distributionLines';

const point = (
  step: number,
  categories: Record<string, number>,
  valueType: DistributionValueType = 'amount',
): DistributionHistoryPoint => ({
  step,
  timestamp: new Date(Date.UTC(2026, 0, 1, 0, step)).toISOString(),
  content: {
    kind: 'categorical',
    valueType,
    categories: Object.entries(categories).map(([label, value]) => ({ label, value })),
  },
});
const options = {
  maxCategories: 20,
  valueMode: 'value' as const,
  xAxis: 'step' as const,
  otherLabel: (count: number) => `other ${count}`,
};
const linesOf = (chart: ReturnType<typeof buildCategoryLines>) =>
  chart?.series.map((series) => [series.id, series.points.map((item) => [item.x, item.value])]);

describe('buildCategoryLines', () => {
  it('記録が無いときとヒストグラムは線にしない', () => {
    expect(buildCategoryLines([], options)).toBeNull();
    expect(
      buildCategoryLines([{ step: 0, timestamp: '2026-01-01T00:00:00.000Z', content: { kind: 'histogram', edges: [0, 1], values: [1] } }], options),
    ).toBeNull();
  });

  it('最新のstepの値の大きい順に1カテゴリ1本で、量の記録が無いstepは0にする', () => {
    const chart = buildCategoryLines([point(0, { ja: 1 }), point(1, { ja: 2, en: 5 })], options);
    expect(linesOf(chart)).toEqual([
      [categoryLineId('en'), [[0, 0], [1, 5]]],
      [categoryLineId('ja'), [[0, 1], [1, 2]]],
    ]);
  });

  it('評価値は記録の無いstepに点を置かない', () => {
    const chart = buildCategoryLines([point(0, { ja: 0.1 }, 'score'), point(1, { ja: 0.2, en: 0.3 }, 'score')], options);
    expect(linesOf(chart)).toEqual([
      [categoryLineId('en'), [[1, 0.3]]],
      [categoryLineId('ja'), [[0, 0.1], [1, 0.2]]],
    ]);
  });

  it('量は本数を超えたカテゴリを「その他」の1本にまとめ、評価値は省いた数を返す', () => {
    const amount = buildCategoryLines([point(0, { ja: 3, en: 2, fr: 1 })], { ...options, maxCategories: 1 });
    expect(amount?.series.map((series) => [series.id, series.label, series.points[0]!.value])).toEqual([
      [categoryLineId('ja'), 'ja', 3],
      [OTHER_CATEGORY_LINE_ID, 'other 2', 3],
    ]);
    const score = buildCategoryLines([point(0, { ja: 0.3, en: 0.2 }, 'score')], { ...options, maxCategories: 1 });
    expect(score?.series).toHaveLength(1);
    expect(score?.omittedCount).toBe(1);
  });

  it('割合はstepごとの合計に対する百分率で、評価値は値のまま描く', () => {
    const share = buildCategoryLines([point(0, { ja: 3, en: 1 })], { ...options, valueMode: 'share' });
    expect(share?.series.map((series) => series.points[0]!.value)).toEqual([75, 25]);
    const score = buildCategoryLines([point(0, { ja: 0.3 }, 'score')], { ...options, valueMode: 'share' });
    expect(score).toMatchObject({ valueMode: 'value', isShareUnavailable: true });
  });

  it('実時間の横軸は記録した時刻のミリ秒', () => {
    const chart = buildCategoryLines([point(2, { ja: 1 })], { ...options, xAxis: 'wall_time' });
    expect(chart?.series[0]!.points[0]!.x).toBe(Date.UTC(2026, 0, 1, 0, 2));
  });
});
