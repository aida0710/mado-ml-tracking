import { describe, expect, it } from 'vitest';
import { selectHistorySteps } from './distributionHistorySampling.js';

describe('推移のstepの間引き', () => {
  it('maxSteps以下ならすべてのstepをそのまま返す', () => {
    expect(selectHistorySteps([0, 5, 10], 3)).toEqual({ steps: [0, 5, 10], sampled: false });
    expect(selectHistorySteps([], 2)).toEqual({ steps: [], sampled: false });
  });

  it('超えたら最初と最後を含めて等間隔に選ぶ', () => {
    const steps = Array.from({ length: 11 }, (_, index) => index * 10);
    expect(selectHistorySteps(steps, 3)).toEqual({ steps: [0, 50, 100], sampled: true });
    expect(selectHistorySteps(steps, 2)).toEqual({ steps: [0, 100], sampled: true });
  });

  it('選んだstepは重ならず、数はmaxStepsちょうど', () => {
    const steps = Array.from({ length: 1001 }, (_, index) => index);
    const { steps: selected } = selectHistorySteps(steps, 1000);
    expect(selected).toHaveLength(1000);
    expect(new Set(selected).size).toBe(1000);
    expect(selected[0]).toBe(0);
    expect(selected.at(-1)).toBe(1000);
  });

  it('最初と最後を含められないmaxStepsは受け付けない', () => {
    expect(() => selectHistorySteps([0, 1, 2], 1)).toThrow();
  });
});
