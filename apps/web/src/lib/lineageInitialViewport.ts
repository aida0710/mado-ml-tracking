import type { Viewport } from '@xyflow/react';

/**
 * 開いた直後の倍率の下限。カードの名前（13px）が11px以上、種類（10px）が8.5px以上に見える。
 * 全体がこれより小さくしないと収まらない図は、全体を収めずに起点の項目のまわりを見せる。
 */
export const LINEAGE_READABLE_ZOOM = 0.85;
// 小さな図を全体で見せるときの上限。mado S3 Data Catalogの全体表示と同じ。
export const LINEAGE_FIT_MAX_ZOOM = 1.15;
// 図の端と枠の間に残す幅（画面のpx）。図の外の空白を見せすぎず、端のカードの枠も切らない。
const VIEWPORT_MARGIN = 24;

interface Size {
  width: number;
  height: number;
}

/**
 * Lineageの図を開いた直後の表示。全体が読める倍率で収まれば全体を真ん中に置く。収まらなければ
 * 読める倍率のまま`startPoint`（起点の項目の中心。図の座標）を真ん中に寄せ、図の外の空白が
 * 出ないよう端で止める。起点が無ければ図の左上（データの始まり）から見せる。
 * `leftInset`は枠の左端から空けておく幅（画面のpx）。左下の拡大・縮小のボタンが、開いた直後の
 * 項目の名前を隠さないようにする。
 */
export function initialLineageViewport({
  canvas,
  content,
  startPoint,
  leftInset = 0,
}: {
  canvas: Size;
  content: Size;
  startPoint: { x: number; y: number } | null;
  leftInset?: number;
}): Viewport {
  const fitZoom = Math.min(
    (canvas.width - leftInset - 2 * VIEWPORT_MARGIN) / content.width,
    (canvas.height - 2 * VIEWPORT_MARGIN) / content.height,
    LINEAGE_FIT_MAX_ZOOM,
  );
  const zoom = Math.max(fitZoom, LINEAGE_READABLE_ZOOM);
  return {
    x: axisOffset({
      canvasLength: canvas.width,
      startInset: leftInset,
      contentLength: content.width * zoom,
      focus: startPoint ? startPoint.x * zoom : null,
    }),
    y: axisOffset({
      canvasLength: canvas.height,
      contentLength: content.height * zoom,
      focus: startPoint ? startPoint.y * zoom : null,
    }),
    zoom,
  };
}

/**
 * 1つの軸の、図の原点の画面上の位置。`focus`は見せたい点の、原点からの画面上の距離。図は
 * `startInset`から枠の終わりまでの間に置く。
 */
function axisOffset({
  canvasLength,
  startInset = 0,
  contentLength,
  focus,
}: {
  canvasLength: number;
  startInset?: number;
  contentLength: number;
  focus: number | null;
}): number {
  const availableLength = canvasLength - startInset;
  if (contentLength + 2 * VIEWPORT_MARGIN <= availableLength)
    return startInset + (availableLength - contentLength) / 2;
  const startEdge = startInset + VIEWPORT_MARGIN;
  const endEdge = canvasLength - contentLength - VIEWPORT_MARGIN;
  if (focus === null) return startEdge;
  return Math.min(startEdge, Math.max(endEdge, startInset + availableLength / 2 - focus));
}
