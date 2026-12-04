import { describe, expect, it } from 'vitest';
import { singleValueRows, valueBarSpans } from './chartSingleValues';
import type { ChartLine } from './metricSeries';

const line = (label: string, values: number[]): ChartLine => ({
  id: label,
  label,
  kind: 'run',
  color: '#2a78d6',
  dashPattern: null,
  points: values.map((value, x) => ({ x, value })),
  smoothedValues: values,
  excludedCount: 0,
});

describe('値が1つずつの図', () => {
  it('どの線も点が1つなら、系列ごとの値の行になる', () => {
    expect(singleValueRows([line('評価: 1', [0.97]), line('評価: 2', [1])])).toEqual([
      { id: '評価: 1', label: '評価: 1', kind: 'run', color: '#2a78d6', dashPattern: null, value: 0.97 },
      { id: '評価: 2', label: '評価: 2', kind: 'run', color: '#2a78d6', dashPattern: null, value: 1 },
    ]);
  });

  it('2点以上の線が1本でもあれば、折れ線のままにする', () => {
    expect(singleValueRows([line('評価', [0.97]), line('学習', [3, 2, 1])])).toBeNull();
  });

  it('点の無い線は行にせず、どの線にも点が無ければ棒にしない', () => {
    expect(singleValueRows([line('評価', [0.5]), line('未記録', [])])?.map((row) => row.label)).toEqual(['評価']);
    expect(singleValueRows([line('未記録', [])])).toBeNull();
  });

  it('棒は0から値まで伸び、負の値は0の線から左へ伸びる', () => {
    expect(valueBarSpans([-1, 3])).toEqual([
      { start: 0, length: 0.25 },
      { start: 0.25, length: 0.75 },
    ]);
  });

  it('正の値だけなら0が左端になり、最大の値が軸の幅いっぱいになる', () => {
    expect(valueBarSpans([2, 4])).toEqual([
      { start: 0, length: 0.5 },
      { start: 0, length: 1 },
    ]);
  });

  it('値がすべて0なら、棒は長さ0になる', () => {
    expect(valueBarSpans([0, 0])).toEqual([
      { start: 0, length: 0 },
      { start: 0, length: 0 },
    ]);
  });
});
