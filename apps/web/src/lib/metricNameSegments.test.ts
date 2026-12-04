import { describe, expect, it } from 'vitest';
import { splitMetricNameAtSeparators } from './metricNameSegments';

describe('メトリクス名の折り返し位置', () => {
  it('ピリオド・下線・スラッシュ・ハイフンの直後で分け、つなげると元の名前に戻る', () => {
    const name = 'evaluation.duration_mean_abs/error-seconds';
    const segments = splitMetricNameAtSeparators(name);
    expect(segments).toEqual(['evaluation.', 'duration_', 'mean_', 'abs/', 'error-', 'seconds']);
    expect(segments.join('')).toBe(name);
  });

  it('区切りの無い名前は1つのまま', () => {
    expect(splitMetricNameAtSeparators('loss')).toEqual(['loss']);
  });
});
