import type { PixelScale } from './chartScale';

// ヒストグラムの区間の位置と、図に描く形。区間は[edges[i], edges[i+1])で、最後の区間だけ上端を含む。

/** `x`を含む区間の番号。どの区間にも入らなければnull。 */
export function binIndexAt(edges: readonly number[], x: number): number | null {
  const last = edges.length - 2;
  if (last < 0 || x < edges[0]! || x > edges[last + 1]!) return null;
  for (let index = 0; index < last; index += 1) if (x < edges[index + 1]!) return index;
  return last;
}

/** キーボードのカーソルが止まる位置。各区間の中央（昇順、重なりは1つ）。 */
export function binMidpoints(edgeLists: readonly (readonly number[])[]): number[] {
  const midpoints = new Set<number>();
  for (const edges of edgeLists)
    for (let index = 0; index + 1 < edges.length; index += 1)
      midpoints.add((edges[index]! + edges[index + 1]!) / 2);
  return [...midpoints].sort((left, right) => left - right);
}

/**
 * 区間の値の輪郭（階段）のSVGのpath。0の高さから始めて0の高さで終える。複数の対象を重ねたとき、
 * 塗った棒どうしが隠し合わないよう輪郭の線で描く。置けない座標があれば空文字列。
 */
export function histogramOutlinePath(
  edges: readonly number[],
  values: readonly number[],
  scales: { x: PixelScale; y: PixelScale },
): string {
  const baseline = scales.y(0);
  const xs = edges.map((edge) => scales.x(edge));
  const ys = values.map((value) => scales.y(value));
  const isPixel = (value: number | undefined): value is number =>
    value !== undefined && Number.isFinite(value);
  if (!isPixel(baseline) || !xs.every(isPixel) || !ys.every(isPixel)) return '';
  const corners: string[] = [`M${xs[0]!.toFixed(1)},${baseline.toFixed(1)}`];
  ys.forEach((y, index) => {
    corners.push(`L${xs[index]!.toFixed(1)},${y.toFixed(1)}`, `L${xs[index + 1]!.toFixed(1)},${y.toFixed(1)}`);
  });
  corners.push(`L${xs.at(-1)!.toFixed(1)},${baseline.toFixed(1)}`);
  return corners.join('');
}
