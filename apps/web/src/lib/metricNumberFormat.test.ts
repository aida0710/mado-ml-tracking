import { describe, expect, it } from 'vitest';
import { formatMetricNumber } from './metricNumberFormat';

describe('formatMetricNumber', () => {
  it('システムメトリクスのバイトは、図の軸と同じ2進の単位で書く', () => {
    expect(formatMetricNumber('system.memory.used_bytes', 13_600_000_000)).toBe('12.7 GiB');
    expect(formatMetricNumber('system.network.received_bytes_per_second', 2048)).toBe('2.0 KiB/s');
  });

  it('割合には%を付ける', () => {
    expect(formatMetricNumber('system.cpu.percent', 45.25)).toBe('45.25%');
  });

  it('とても小さい値は0を並べず指数で書き、表と比較で同じ形にする', () => {
    expect(formatMetricNumber('model.bias', 1.39449e-17)).toBe('1.39449e-17');
    expect(formatMetricNumber('model.bias', 1.39449e-17, { compact: true })).toBe('1.394e-17');
  });

  it('ふつうの値は有効数字で丸める', () => {
    expect(formatMetricNumber('val_loss', 0.9209516501760575)).toBe('0.920952');
    expect(formatMetricNumber('val_loss', 0.9209516501760575, { compact: true })).toBe('0.921');
  });
});
