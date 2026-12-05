import type { ChartLine } from './metricSeries';

// 1回しか記録していないメトリクス（評価の結果など）の図。どの線も点が1つなら、横軸に意味が
// 無いので、折れ線ではなく系列ごとの値を棒で並べる。

/** 棒で並べる1つの系列。色と線種は、ほかの図の同じ系列と同じにする。 */
export interface SingleValueRow {
  id: string;
  label: string;
  kind: ChartLine['kind'];
  color: string;
  dashPattern: string | null;
  value: number;
}

/**
 * どの線も点が1つ以下で、少なくとも1本に点があれば、点のある線を棒の行にする。2点以上の線が
 * 1本でもあれば折れ線で描くのでnull。点の無い線は何も描かないので行にしない。
 */
export function singleValueRows(lines: readonly ChartLine[]): SingleValueRow[] | null {
  if (lines.some((line) => line.points.length > 1)) return null;
  const rows = lines.flatMap((line): SingleValueRow[] => {
    const [point] = line.points;
    if (!point || !Number.isFinite(point.value)) return [];
    return [
      {
        id: line.id,
        label: line.label,
        kind: line.kind,
        color: line.color,
        dashPattern: line.dashPattern,
        value: point.value,
      },
    ];
  });
  return rows.length ? rows : null;
}

/** 棒の始まり（0の位置）と長さ。どちらも値の軸の幅に対する割合（0〜1）。 */
export interface ValueBarSpan {
  start: number;
  length: number;
}

/**
 * 0から値までの棒。値の軸は0と全部の値を含むので、負の値は0の位置から左へ伸びる。値がすべて0なら
 * 棒は長さ0になる（値は棒の横の数字で読む）。
 */
export function valueBarSpans(values: readonly number[]): ValueBarSpan[] {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const range = max - min;
  if (range === 0) return values.map(() => ({ start: 0, length: 0 }));
  const zero = (0 - min) / range;
  return values.map((value) => {
    const position = (value - min) / range;
    return { start: Math.min(zero, position), length: Math.abs(position - zero) };
  });
}
