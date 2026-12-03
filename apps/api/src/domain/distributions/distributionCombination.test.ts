import { describe, expect, it } from 'vitest';
import { combineCategories, combineHistograms, haveSameEdges } from './distributionCombination.js';

const first = { categories: [{ label: 'ja', value: 10 }, { label: 'en', value: 30 }] };
const second = { categories: [{ label: 'en', value: 10 }, { label: 'fr', value: 4 }] };

describe('分布の合計と平均', () => {
  it('カテゴリの合計は記録の無いラベルを0として足し、ラベルは最初に現れた順', () => {
    expect(combineCategories([first, second], 'sum')).toEqual([
      { label: 'ja', value: 10, sourceCount: 1 },
      { label: 'en', value: 40, sourceCount: 2 },
      { label: 'fr', value: 4, sourceCount: 1 },
    ]);
  });

  it('カテゴリの平均はそのラベルを記録した対象の数で割る', () => {
    expect(combineCategories([first, second], 'mean')).toEqual([
      { label: 'ja', value: 10, sourceCount: 1 },
      { label: 'en', value: 20, sourceCount: 2 },
      { label: 'fr', value: 4, sourceCount: 1 },
    ]);
  });

  it('入力の記録を書き換えない', () => {
    const recorded = { categories: [{ label: 'ja', value: 1 }] };
    combineCategories([recorded, recorded], 'sum');
    expect(recorded.categories).toEqual([{ label: 'ja', value: 1 }]);
  });

  it('ヒストグラムは区間ごとに合計・平均し、対象の数を返す', () => {
    const histograms = [
      { edges: [0, 1, 2], values: [1, 3] },
      { edges: [0, 1, 2], values: [5, 0] },
    ];
    expect(combineHistograms(histograms, 'sum')).toEqual({ edges: [0, 1, 2], values: [6, 3], sourceCount: 2 });
    expect(combineHistograms(histograms, 'mean')).toEqual({
      edges: [0, 1, 2],
      values: [3, 1.5],
      sourceCount: 2,
    });
  });

  it('区間の端がすべて同じときだけ同じ区間とみなす', () => {
    expect(haveSameEdges([0, 1, 2], [0, 1, 2])).toBe(true);
    expect(haveSameEdges([0, 1, 2], [0, 1, 3])).toBe(false);
    expect(haveSameEdges([0, 1, 2], [0, 1])).toBe(false);
  });
});
