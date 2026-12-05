import type { MetricSeries } from '@mmt/contracts';
import { describe, expect, it } from 'vitest';
import { formatLatestMetricValue, lastStepsOfSeries, splitLatestMetrics } from './runLatestMetrics';
import { formatMetricNumber } from './metricNumberFormat';

describe('Runのメトリクスの最後の値', () => {
  it('システムメトリクスを学習の値から分け、それぞれキーの順に並べる', () => {
    const { metricRows, systemMetricRows } = splitLatestMetrics({
      'val.loss': 0.5,
      'system.cpu.percent': 40,
      'train.loss': 0.25,
      'system.gpu.0.utilization_percent': 90,
    });
    expect(metricRows.map((row) => row.key)).toEqual(['train.loss', 'val.loss']);
    expect(systemMetricRows.map((row) => row.key)).toEqual([
      'system.cpu.percent',
      'system.gpu.0.utilization_percent',
    ]);
  });

  it('数はキーの単位で書き、非有限の値は記録された文字のまま出す', () => {
    expect(formatLatestMetricValue({ key: 'system.cpu.percent', value: 40 })).toBe(
      formatMetricNumber('system.cpu.percent', 40),
    );
    expect(formatLatestMetricValue({ key: 'train.loss', value: 'NaN' })).toBe('NaN');
    expect(formatLatestMetricValue({ key: 'train.loss', value: '-Infinity' })).toBe('-Infinity');
  });

  it('1点に間引いた系列の最後の点のstepを、キーごとの最後のstepにする', () => {
    const steps = lastStepsOfSeries([
      { runId: 'run', key: 'train.loss', points: [{ step: 59, value: 0.1 }] },
      { runId: 'run', key: 'val.loss', points: [] },
    ] as unknown as MetricSeries[]);
    expect(steps.get('train.loss')).toBe(59);
    expect(steps.has('val.loss')).toBe(false);
  });
});
