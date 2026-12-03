import { binIndexAt } from './histogramGeometry';
import type { ChartValueAtX } from './metricSeries';

// ヒストグラムのツールチップの中身。区間は対象ごとに違ってよいので、見出しに区間を出すのは、値を
// 出すすべての対象の区間が同じときだけにする。違えば見出しはポインタの位置にし、行ごとにその対象の
// 区間を添える。見出しの区間と、行の値が属する区間を食い違わせないため。

export interface HistogramTooltipSeries {
  edges: readonly number[];
  values: readonly number[];
  source: Pick<ChartValueAtX, 'id' | 'label' | 'color' | 'dashPattern'>;
}

/** 見出しと行の名前の書き方（表示の言語と数の書き方は図が決める）。 */
export interface HistogramTooltipText {
  binRange: (start: number, end: number) => string;
  /** 区間の違う対象を並べるときの、見出しのポインタの位置。 */
  position: (x: number) => string;
  /** 区間の違う対象を並べるときの、行の名前（対象の名前とその対象の区間）。 */
  rowLabel: (label: string, binRange: string) => string;
}

export interface HistogramTooltip {
  xText: string;
  rows: ChartValueAtX[];
}

/** `x`での対象ごとの値（渡した順）と見出し。どの対象の区間にも入らなければnull。 */
export function histogramTooltipAt(
  series: readonly HistogramTooltipSeries[],
  x: number,
  text: HistogramTooltipText,
): HistogramTooltip | null {
  const hits = series.flatMap(({ edges, values, source }) => {
    const bin = binIndexAt(edges, x);
    return bin === null ? [] : [{ source, value: values[bin]!, start: edges[bin]!, end: edges[bin + 1]! }];
  });
  const [first] = hits;
  if (!first) return null;
  const isSharedBin = hits.every((hit) => hit.start === first.start && hit.end === first.end);
  return {
    xText: isSharedBin ? text.binRange(first.start, first.end) : text.position(x),
    rows: hits.map(({ source, value, start, end }) => ({
      id: source.id,
      label: isSharedBin ? source.label : text.rowLabel(source.label, text.binRange(start, end)),
      color: source.color,
      dashPattern: source.dashPattern,
      value,
    })),
  };
}
