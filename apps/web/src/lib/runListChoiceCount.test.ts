import { describe, expect, it } from 'vitest';
import { changedRunListChoiceCount } from './runListChoiceCount';

describe('Runの一覧の選択欄のうち既定から変えた数', () => {
  it('どれも既定なら0になる', () => {
    expect(changedRunListChoiceCount({ status: '', kinds: [], sort: 'newest' })).toBe(0);
  });

  it('状態・実行種別・並び順を変えると、変えた欄の数になる', () => {
    expect(changedRunListChoiceCount({ status: 'running', kinds: [], sort: 'newest' })).toBe(1);
    expect(changedRunListChoiceCount({ status: 'failed', kinds: ['training'], sort: 'oldest' })).toBe(3);
  });

  it('実行種別を2つ選んでいても、1つの欄として数える', () => {
    expect(changedRunListChoiceCount({ status: '', kinds: ['inference', 'evaluation'], sort: 'newest' })).toBe(1);
  });
});
