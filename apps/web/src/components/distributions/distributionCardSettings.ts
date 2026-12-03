import { DISTRIBUTION_PANEL_DEFAULT_MAX_CATEGORIES } from '@mmt/contracts';

// データセットのバージョンの分布のカードの描き方。パネルの設定は無く、値の大きい順に既定の本数を出す。

/** カードを2列に並べても画面に収まる高さ。行が入りきらなければ図の中でスクロールする。 */
export const DISTRIBUTION_CARD_CHART_HEIGHT_PX = 320;

export const DISTRIBUTION_CARD_SETTINGS = {
  sort: 'value_desc',
  maxCategories: DISTRIBUTION_PANEL_DEFAULT_MAX_CATEGORIES,
  xAxis: 'step',
} as const;
