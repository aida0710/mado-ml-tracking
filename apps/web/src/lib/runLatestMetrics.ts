import type { LatestMetricValue, MetricSeries } from '@mmt/contracts';
import { formatMetricNumber } from './metricNumberFormat';
import { isSystemMetricKey } from './systemMetricKeys';

export interface LatestMetricRow {
  key: string;
  value: LatestMetricValue;
}

/**
 * RunのlatestMetricsを、学習などのメトリクスとシステムメトリクス（system.*）に分け、それぞれ
 * キーの順に並べる。システムメトリクスはworkerが一定の間隔で取るもので、学習の値と並べると探しにくい。
 */
export function splitLatestMetrics(latestMetrics: Record<string, LatestMetricValue>): {
  metricRows: LatestMetricRow[];
  systemMetricRows: LatestMetricRow[];
} {
  const rows = Object.entries(latestMetrics)
    .map(([key, value]) => ({ key, value }))
    .sort((left, right) => left.key.localeCompare(right.key));
  return {
    metricRows: rows.filter((row) => !isSystemMetricKey(row.key)),
    systemMetricRows: rows.filter((row) => isSystemMetricKey(row.key)),
  };
}

/** 値はキーの単位で書く（formatMetricNumber）。APIが文字列で返す非有限の値（'NaN'など）はそのまま出す。 */
export function formatLatestMetricValue({ key, value }: LatestMetricRow): string {
  return typeof value === 'number' ? formatMetricNumber(key, value) : value;
}

/**
 * 1点に間引いた系列（`maxPoints: 1`、x軸はstep）から、キーごとの最後のstep。バケットのstepは
 * その中の有限な値の最後のstepなので、最後の値が非有限のキーには使わない（呼び出し側が「—」にする）。
 */
export function lastStepsOfSeries(series: readonly MetricSeries[]): Map<string, number> {
  const steps = new Map<string, number>();
  for (const { key, points } of series) {
    const lastPoint = points.at(-1);
    if (lastPoint) steps.set(key, lastPoint.step);
  }
  return steps;
}
