import { describe, expect, it } from 'vitest';
import { RUN_COMPARISON_MAX_RUNS, RUN_COMPARISON_MIN_RUNS } from '@mmt/contracts';
import {
  canRemoveComparedRun,
  remainingComparisonSlots,
  withComparedRuns,
  withoutComparedRun,
} from './comparisonRunSelection';

const runIdsOf = (count: number) => Array.from({ length: count }, (_, index) => `r${index}`);

describe('比較の画面でRunを外す', () => {
  it('外すとそのRunだけが消え、順は保つ', () => {
    expect(withoutComparedRun(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
  });

  it('下限の件数のときは外せず、元のままになる', () => {
    const minimum = runIdsOf(RUN_COMPARISON_MIN_RUNS);
    expect(canRemoveComparedRun(minimum.length)).toBe(false);
    expect(withoutComparedRun(minimum, minimum[0]!)).toEqual(minimum);
    expect(canRemoveComparedRun(RUN_COMPARISON_MIN_RUNS + 1)).toBe(true);
  });
});

describe('比較の画面でRunを足す', () => {
  it('選んだRunを後ろに足し、比べているRunと重複は足さない', () => {
    expect(withComparedRuns(['a', 'b'], ['c', 'a', 'c', 'd'])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('上限を超える分は足さず、残りの枠は0になる', () => {
    const almostFull = runIdsOf(RUN_COMPARISON_MAX_RUNS - 1);
    expect(remainingComparisonSlots(almostFull.length)).toBe(1);
    const added = withComparedRuns(almostFull, ['x', 'y']);
    expect(added).toHaveLength(RUN_COMPARISON_MAX_RUNS);
    expect(added.at(-1)).toBe('x');
    expect(remainingComparisonSlots(added.length)).toBe(0);
  });
});
