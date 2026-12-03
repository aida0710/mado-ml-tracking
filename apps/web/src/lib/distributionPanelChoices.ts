import {
  DISTRIBUTION_PANEL_MAX_CATEGORIES,
  type DistributionChartPanelConfig,
  type DistributionCombine,
  type DistributionValueType,
} from '@mmt/contracts';
import type { NewDistributionChartPanel } from './chartPanelLayout';

// 分布のパネルの設定で選べるもの。ページ（対象のRunの数）とkey（種類・値の意味）で決まり、
// 編集画面はここで選べるものだけを出す。選択欄に出す設定と保存する設定は、ここで選べる範囲へ直す。

export interface DistributionPanelChoices {
  /** 対象をまとめられる（合計・平均）。Runが1つのページでは無い。 */
  canCombine: boolean;
  /** 推移を描ける。Runが1つのページだけ。 */
  canShowTrend: boolean;
  /** keyの記録がヒストグラムだけ。推移とカテゴリの並び・本数は無い。 */
  isHistogramOnly: boolean;
  /** カテゴリの値の意味。分からない間はnullで、どれも選べる（断られればAPIの文を出す）。 */
  valueType: DistributionValueType | null;
}

type Display = DistributionChartPanelConfig['display'];
type ValueMode = DistributionChartPanelConfig['valueMode'];

/** 選べる表示。推移はRunが1つでカテゴリの分布のときだけ。 */
export const allowedDisplays = (choices: DistributionPanelChoices): Display[] =>
  choices.canShowTrend && !choices.isHistogramOnly ? ['bars', 'lines'] : ['bars'];

/** 選べるまとめ方。評価値（score）は足し合わせないので合計が無い。 */
export function allowedCombines(choices: DistributionPanelChoices): DistributionCombine[] {
  if (!choices.canCombine) return ['none'];
  return choices.valueType === 'score' ? ['none', 'mean'] : ['none', 'sum', 'mean'];
}

/** 選べる値の出し方。評価値の割合には意味が無い。 */
export const allowedValueModes = (choices: DistributionPanelChoices): ValueMode[] =>
  choices.valueType === 'score' ? ['value'] : ['value', 'share'];

/** 本数を1〜DISTRIBUTION_PANEL_MAX_CATEGORIESの整数にする。数でない入力は1。 */
export const clampMaxCategories = (value: number): number =>
  Number.isFinite(value) ? Math.min(DISTRIBUTION_PANEL_MAX_CATEGORIES, Math.max(1, Math.round(value))) : 1;

/**
 * 設定を選べる範囲へ直す。選べない表示は棒グラフ、まとめ方は平均（まとめられなければ対象ごと）、
 * 値は値にする。グループ化は対象をまとめる（合計・平均）ときだけ残す（APIの決まり）。
 */
export function fitDistributionPanel(
  panel: NewDistributionChartPanel,
  choices: DistributionPanelChoices,
): NewDistributionChartPanel {
  const display = allowedDisplays(choices).includes(panel.display) ? panel.display : 'bars';
  const combines = allowedCombines(choices);
  const combine = combines.includes(panel.combine) ? panel.combine : choices.canCombine ? 'mean' : 'none';
  const valueMode = allowedValueModes(choices).includes(panel.valueMode) ? panel.valueMode : 'value';
  const { groupBy, ...rest } = panel;
  const keepsGrouping = groupBy !== undefined && combine !== 'none';
  return {
    ...rest,
    display,
    combine,
    valueMode,
    maxCategories: clampMaxCategories(panel.maxCategories),
    ...(keepsGrouping ? { groupBy } : {}),
  };
}
