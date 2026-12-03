import { describe, expect, it } from 'vitest';
import { binIndexAt, binMidpoints, histogramOutlinePath } from './histogramGeometry';

describe('ヒストグラムの区間', () => {
  it('区間は下端を含んで上端を含まず、最後の区間だけ上端を含む', () => {
    const edges = [0, 1, 2];
    expect([binIndexAt(edges, 0), binIndexAt(edges, 1), binIndexAt(edges, 2)]).toEqual([0, 1, 1]);
    expect([binIndexAt(edges, -0.1), binIndexAt(edges, 2.1), binIndexAt([], 0)]).toEqual([null, null, null]);
  });

  it('キーボードは対象をまたいだ区間の中央に重ねずに止まる', () => {
    expect(binMidpoints([[0, 2, 4], [0, 2]])).toEqual([1, 3]);
  });

  it('輪郭は0の高さから階段で上り、0の高さで終わる', () => {
    const scale = (value: number) => value * 10;
    expect(histogramOutlinePath([0, 1, 2], [3, 1], { x: scale, y: scale })).toBe(
      'M0.0,0.0L0.0,30.0L10.0,30.0L10.0,10.0L20.0,10.0L20.0,0.0',
    );
    expect(histogramOutlinePath([0, 1], [Number.NaN], { x: scale, y: scale })).toBe('');
  });
});
