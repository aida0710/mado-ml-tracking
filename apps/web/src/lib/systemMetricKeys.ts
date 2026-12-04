// mado ML TrackingのworkerとPython SDK（mado-tracking）が記録するシステムメトリクス
// （`system.cpu.percent`、`system.gpu.0.utilization_percent`、...）を、分類と単位に振り分ける。

import type { ChartValueUnit } from './chartTicks';

export type SystemMetricCategory = 'cpu' | 'memory' | 'disk' | 'network' | 'gpu' | 'other';
export type SystemMetricUnit =
  | 'percent'
  | 'bytes'
  | 'bytes_per_second'
  | 'load'
  | 'celsius'
  | 'watts'
  | 'value';

export interface SystemMetricKey {
  key: string;
  category: SystemMetricCategory;
  /** GPUのメトリクスではnvidia-smi/NVMLのインデックス、それ以外はnull。 */
  gpuIndex: number | null;
  unit: SystemMetricUnit;
}

const SYSTEM_PREFIX = 'system.';

export const isSystemMetricKey = (key: string) => key.startsWith(SYSTEM_PREFIX);

// 名前の最後の部分の接尾辞 → 単位。`_bytes_per_second`が勝つように、長い接尾辞を先に置く。
const unitSuffixes: Array<[string, SystemMetricUnit]> = [
  ['bytes_per_second', 'bytes_per_second'],
  ['bytes', 'bytes'],
  ['percent', 'percent'],
  ['celsius', 'celsius'],
  ['watts', 'watts'],
  ['load1', 'load'],
];
const categoriesOfArea: Record<string, SystemMetricCategory> = {
  cpu: 'cpu',
  memory: 'memory',
  process: 'memory',
  disk: 'disk',
  network: 'network',
  gpu: 'gpu',
};

/** システムメトリクスでないキーにはnull。 */
export function classifySystemMetricKey(key: string): SystemMetricKey | null {
  if (!isSystemMetricKey(key)) return null;
  const [, area = '', ...rest] = key.split('.');
  const category = categoriesOfArea[area] ?? 'other';
  const gpuIndex = category === 'gpu' && /^\d+$/.test(rest[0] ?? '') ? Number(rest[0]) : null;
  const name = rest.at(-1) ?? '';
  const unit = unitSuffixes.find(([suffix]) => name.endsWith(suffix))?.[1] ?? 'value';
  return { key, category: category === 'gpu' && gpuIndex === null ? 'other' : category, gpuIndex, unit };
}

const valueUnitOfSystemUnit: Partial<Record<SystemMetricUnit, ChartValueUnit>> = {
  bytes: 'bytes',
  bytes_per_second: 'bytes_per_second',
};

/** パネルの値の軸に出す単位。すべてのキーがバイトを測るときだけ、バイトの単位にする。 */
export function chartValueUnit(keys: readonly string[]): ChartValueUnit {
  const units = new Set(
    keys.map((key) => {
      const unit = classifySystemMetricKey(key)?.unit;
      return (unit && valueUnitOfSystemUnit[unit]) ?? 'number';
    }),
  );
  return units.size === 1 ? [...units][0]! : 'number';
}

export interface SystemMetricPanelGroup {
  /** 分類・GPUのインデックス・単位から作るid。例: `gpu.0.percent`。 */
  id: string;
  category: SystemMetricCategory;
  gpuIndex: number | null;
  unit: SystemMetricUnit;
  metricKeys: string[];
}

const categoryOrder: SystemMetricCategory[] = ['cpu', 'memory', 'disk', 'network', 'gpu', 'other'];
const unitOrder: SystemMetricUnit[] = [
  'percent',
  'bytes',
  'bytes_per_second',
  'load',
  'celsius',
  'watts',
  'value',
];

/**
 * 分類・GPUのインデックス・単位ごとに1つのグループを作り、決まった順（CPU、メモリ、ディスク、
 * ネットワーク、各GPU、残り）に並べる。分類できないsystemの名前は、単位が合わないかもしれない
 * パネルに混ぜず、それぞれ専用のグループにする。
 */
export function groupSystemMetricKeys(keys: string[]): SystemMetricPanelGroup[] {
  const groups = new Map<string, SystemMetricPanelGroup>();
  for (const key of [...new Set(keys)].sort()) {
    const metric = classifySystemMetricKey(key);
    if (!metric) continue;
    const id =
      metric.category === 'other' || metric.unit === 'value'
        ? `other.${key}`
        : [metric.category, metric.gpuIndex, metric.unit].filter((part) => part !== null).join('.');
    const group = groups.get(id) ?? {
      id,
      category: metric.unit === 'value' ? 'other' : metric.category,
      gpuIndex: metric.unit === 'value' ? null : metric.gpuIndex,
      unit: metric.unit,
      metricKeys: [],
    };
    group.metricKeys.push(key);
    groups.set(id, group);
  }
  return [...groups.values()].sort(
    (left, right) =>
      categoryOrder.indexOf(left.category) - categoryOrder.indexOf(right.category) ||
      (left.gpuIndex ?? 0) - (right.gpuIndex ?? 0) ||
      unitOrder.indexOf(left.unit) - unitOrder.indexOf(right.unit) ||
      left.id.localeCompare(right.id),
  );
}
