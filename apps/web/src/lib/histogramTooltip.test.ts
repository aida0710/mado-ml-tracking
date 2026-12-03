import { describe, expect, it } from 'vitest';
import { histogramTooltipAt, type HistogramTooltipSeries, type HistogramTooltipText } from './histogramTooltip';

const text: HistogramTooltipText = {
  binRange: (start, end) => `${start}〜${end}`,
  position: (x) => `x=${x}`,
  rowLabel: (label, binRange) => `${label}（${binRange}）`,
};
const series = (id: string, edges: number[], values: number[]): HistogramTooltipSeries => ({
  edges,
  values,
  source: { id, label: id, color: '#000', dashPattern: null },
});
const rowsOf = (tooltip: ReturnType<typeof histogramTooltipAt>) =>
  tooltip?.rows.map((row) => [row.label, row.value]);

describe('ヒストグラムのツールチップ', () => {
  const narrow = series('A', [0, 2, 5], [1, 2]);
  const wide = series('B', [0, 5, 10], [10, 20]);

  it('区間の違う対象が重なる位置では、見出しを位置にして行ごとにその対象の区間を添える', () => {
    const tooltip = histogramTooltipAt([narrow, wide], 3, text);
    expect(tooltip?.xText).toBe('x=3');
    expect(rowsOf(tooltip)).toEqual([
      ['A（2〜5）', 2],
      ['B（0〜5）', 10],
    ]);
  });

  it('最初の対象の範囲の外でも、値を出す対象の区間を見出しにする', () => {
    const tooltip = histogramTooltipAt([narrow, wide], 7, text);
    expect(tooltip?.xText).toBe('5〜10');
    expect(rowsOf(tooltip)).toEqual([['B', 20]]);
  });

  it('区間が同じ対象だけなら、見出しにその区間を出し、行は対象の名前だけにする', () => {
    const tooltip = histogramTooltipAt([narrow, series('C', [0, 2, 5], [3, 4])], 1, text);
    expect(tooltip?.xText).toBe('0〜2');
    expect(rowsOf(tooltip)).toEqual([
      ['A', 1],
      ['C', 3],
    ]);
  });

  it('どの対象の区間にも入らない位置では出さない', () => {
    expect(histogramTooltipAt([narrow, wide], -1, text)).toBeNull();
    expect(histogramTooltipAt([narrow, wide], 11, text)).toBeNull();
  });
});
