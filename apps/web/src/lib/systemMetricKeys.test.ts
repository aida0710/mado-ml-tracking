import { describe, expect, it } from 'vitest';
import {
  chartValueUnit,
  classifySystemMetricKey,
  groupSystemMetricKeys,
  isSystemMetricKey,
} from './systemMetricKeys';

describe('classifySystemMetricKey', () => {
  it.each([
    ['system.cpu.percent', 'cpu', null, 'percent'],
    ['system.memory.used_bytes', 'memory', null, 'bytes'],
    ['system.process.memory_bytes', 'memory', null, 'bytes'],
    ['system.disk.read_bytes_per_second', 'disk', null, 'bytes_per_second'],
    ['system.network.sent_bytes_per_second', 'network', null, 'bytes_per_second'],
    ['system.gpu.1.utilization_percent', 'gpu', 1, 'percent'],
    ['system.gpu.12.memory_total_bytes', 'gpu', 12, 'bytes'],
    ['system.gpu.0.temperature_celsius', 'gpu', 0, 'celsius'],
    ['system.gpu.0.power_watts', 'gpu', 0, 'watts'],
  ])('puts %s under %s GPU %s in %s', (key, category, gpuIndex, unit) => {
    expect(classifySystemMetricKey(key)).toMatchObject({ category, gpuIndex, unit });
  });

  it('ignores metrics that are not system metrics', () => {
    expect(classifySystemMetricKey('train/loss')).toBeNull();
    expect(classifySystemMetricKey('system/cpu_utilization_percentage')).toBeNull();
    expect(isSystemMetricKey('systemic_error')).toBe(false);
  });
});

describe('groupSystemMetricKeys', () => {
  it('並べる順はCPU、メモリ、GPUのインデックスの順', () => {
    const groups = groupSystemMetricKeys([
      'system.gpu.1.utilization_percent',
      'system.gpu.0.utilization_percent',
      'system.memory.used_bytes',
      'system.cpu.percent',
    ]);
    expect(groups.map((group) => group.id)).toEqual([
      'cpu.percent',
      'memory.bytes',
      'gpu.0.percent',
      'gpu.1.percent',
    ]);
  });

  it('同じ分類と単位のメトリクスは1つのパネルに描く', () => {
    const [memory] = groupSystemMetricKeys(['system.memory.used_bytes', 'system.process.rss_bytes']);
    expect(memory?.metricKeys).toEqual(['system.memory.used_bytes', 'system.process.rss_bytes']);
  });

  it('gives an unknown system name a panel of its own', () => {
    const groups = groupSystemMetricKeys(['system.custom.counter', 'system.cpu.percent']);
    expect(groups.map((group) => [group.id, group.category])).toEqual([
      ['cpu.percent', 'cpu'],
      ['other.system.custom.counter', 'other'],
    ]);
  });
});

describe('chartValueUnit', () => {
  it('bytesの系統だけの図はbytes、bytes/秒だけの図はbytes_per_secondの目盛りにする', () => {
    expect(chartValueUnit(['system.memory.used_bytes', 'system.process.rss_bytes'])).toBe('bytes');
    expect(chartValueUnit(['system.disk.read_bytes_per_second'])).toBe('bytes_per_second');
  });

  it('単位の違うmetricや学習のmetricが混ざれば数値のまま出す', () => {
    expect(chartValueUnit(['system.memory.used_bytes', 'system.disk.read_bytes_per_second'])).toBe('number');
    expect(chartValueUnit(['train.loss'])).toBe('number');
  });
});
