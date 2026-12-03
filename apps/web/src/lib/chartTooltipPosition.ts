// 図のツールチップの箱を置く位置。メトリクスの図、ヒストグラム、カテゴリの横棒が同じ置き方をする。

/** ポインタとツールチップの箱の間隔。 */
export const TOOLTIP_OFFSET_PIXELS = 14;
/** キーボードのカーソルのツールチップを、プロットの上端からこれだけ下に置く。 */
export const KEYBOARD_TOOLTIP_TOP_PIXELS = 8;

/** 図の左上からのピクセル。`alignRight`なら箱を基準の点の左に置く。 */
export interface ChartTooltipPosition {
  left: number;
  top: number;
  alignRight: boolean;
}

/**
 * 基準の点（ポインタかキーボードのカーソル。図の左上からのピクセル）から右下へ離した箱の位置。
 * 図の右半分では点の左に置き、箱が図の外へはみ出さないようにする。
 */
export function tooltipPositionAt({
  pixelX,
  pixelY,
  chartWidth,
}: {
  pixelX: number;
  pixelY: number;
  chartWidth: number;
}): ChartTooltipPosition {
  const alignRight = pixelX > chartWidth / 2;
  return {
    left: alignRight ? pixelX - TOOLTIP_OFFSET_PIXELS : pixelX + TOOLTIP_OFFSET_PIXELS,
    top: pixelY + TOOLTIP_OFFSET_PIXELS,
    alignRight,
  };
}
