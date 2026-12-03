import type { DistributionCombine } from './distributions.js';

/**
 * メトリクスのグラフのパネル。`relative_time`はRunの開始（またはメトリクスの最初の点）からの
 * 秒数、`wall_time`はエポックからのミリ秒、`metric`は同じstepでの`metricKey`の値を使う。
 */
export interface ChartXAxis {
  kind: 'step' | 'relative_time' | 'wall_time' | 'metric';
  metricKey?: string;
}
/** `weight`は選んだ種類の平滑化の強さで、0（平滑化しない）から1まで。 */
export interface ChartSmoothing {
  kind: 'none' | 'ema' | 'gaussian' | 'running_average';
  weight: number;
}
/** `key`はタグかparameterの名前。`experiment`では無い。 */
export interface RunGroupBy {
  kind: 'tag' | 'param' | 'experiment';
  key?: string;
}
/** 12列のレイアウトでのグリッドのセル。 */
export interface ChartPanelPlacement {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** メトリクスの折れ線のパネル。 */
export interface LineChartPanelConfig {
  id: string;
  kind: 'line';
  title?: string;
  metricKeys: string[];
  xAxis: ChartXAxis;
  yScale: 'linear' | 'log';
  smoothing: ChartSmoothing;
  /** 間引いたバケットか、Runのグループの最小・最大の帯を描く。 */
  showRange: boolean;
  groupBy?: RunGroupBy;
  layout: ChartPanelPlacement;
}

/** パネルの高さで読める棒の本数。 */
export const DISTRIBUTION_PANEL_DEFAULT_MAX_CATEGORIES = 20;
export const DISTRIBUTION_PANEL_MAX_CATEGORIES = 100;
/** `value_desc`と`value_asc`は値の順、`label`はラベルの順。ヒストグラムは常に区間の順。 */
export type DistributionPanelSort = 'value_desc' | 'value_asc' | 'label';

/**
 * 分布（`Distribution`）のパネル。`bars`は対象（Run・DatasetVersion）の最新の記録の棒グラフ、
 * `lines`はカテゴリごとの推移の折れ線（Runが1つのときだけ描く。`xAxis`はその横軸）。
 * `maxCategories`は`sort`の順で先頭から出す本数で、量（`amount`）なら残りを「その他」に
 * まとめる。`valueMode`の`share`は対象・グループごとの合計に対する割合で、量のときだけ。
 * `groupBy`はRunが対象で、`combine`がsum/meanのときだけ。
 */
export interface DistributionChartPanelConfig {
  id: string;
  kind: 'distribution';
  title?: string;
  distributionKey: string;
  display: 'bars' | 'lines';
  xAxis: 'step' | 'wall_time';
  combine: DistributionCombine;
  valueMode: 'value' | 'share';
  sort: DistributionPanelSort;
  maxCategories: number;
  groupBy?: RunGroupBy;
  layout: ChartPanelPlacement;
}

export type ChartPanelConfig = LineChartPanelConfig | DistributionChartPanelConfig;
export type ChartPanelKind = ChartPanelConfig['kind'];

export interface ChartPanelLayout {
  version: 1;
  columns: 12;
  panels: ChartPanelConfig[];
}
