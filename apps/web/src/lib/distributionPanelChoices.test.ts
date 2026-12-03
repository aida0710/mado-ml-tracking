import { describe, expect, it } from 'vitest';
import { createDistributionPanelConfig } from './chartPanelLayout';
import {
  allowedCombines,
  allowedDisplays,
  allowedValueModes,
  clampMaxCategories,
  fitDistributionPanel,
  type DistributionPanelChoices,
} from './distributionPanelChoices';

const choices = (changes: Partial<DistributionPanelChoices> = {}): DistributionPanelChoices => ({
  canCombine: true,
  canShowTrend: false,
  isHistogramOnly: false,
  valueType: 'amount',
  ...changes,
});

describe('分布のパネルで選べるもの', () => {
  it('評価値は合計と割合を選べない', () => {
    expect(allowedCombines(choices({ valueType: 'score' }))).toEqual(['none', 'mean']);
    expect(allowedValueModes(choices({ valueType: 'score' }))).toEqual(['value']);
    expect(allowedCombines(choices())).toEqual(['none', 'sum', 'mean']);
  });

  it('Runが1つのページはまとめられず、推移はカテゴリの分布だけ描ける', () => {
    expect(allowedCombines(choices({ canCombine: false }))).toEqual(['none']);
    expect(allowedDisplays(choices({ canShowTrend: true }))).toEqual(['bars', 'lines']);
    expect(allowedDisplays(choices({ canShowTrend: true, isHistogramOnly: true }))).toEqual(['bars']);
  });

  it('本数は1から上限までの整数にする', () => {
    expect([clampMaxCategories(0), clampMaxCategories(2.6), clampMaxCategories(500), clampMaxCategories(Number.NaN)]).toEqual([
      1, 3, 100, 1,
    ]);
  });
});

describe('fitDistributionPanel', () => {
  it('評価値の合計と割合は平均と値に直す', () => {
    const panel = { ...createDistributionPanelConfig('error_rate', 'sum'), valueMode: 'share' as const };
    expect(fitDistributionPanel(panel, choices({ valueType: 'score' }))).toMatchObject({
      combine: 'mean',
      valueMode: 'value',
    });
  });

  it('まとめられないページでは対象ごとにし、グループ化を外す', () => {
    const panel = { ...createDistributionPanelConfig('language_hours', 'mean'), groupBy: { kind: 'experiment' as const } };
    const fitted = fitDistributionPanel(panel, choices({ canCombine: false }));
    expect(fitted.combine).toBe('none');
    expect(fitted).not.toHaveProperty('groupBy');
  });

  it('描けない推移は棒グラフに戻す', () => {
    const panel = { ...createDistributionPanelConfig('segment_seconds'), display: 'lines' as const };
    expect(fitDistributionPanel(panel, choices({ canShowTrend: true, isHistogramOnly: true })).display).toBe('bars');
  });
});
