import { formatBytes, formatCompactNumber, formatNumber } from './format';
import { classifySystemMetricKey, type SystemMetricUnit } from './systemMetricKeys';

/**
 * メトリクスの数値の書き方。Runの表・比較の表・最後の値の一覧で同じ値が同じに見えるよう、
 * どの画面もここを通す。システムメトリクスはキーの単位で書き（バイトは図と同じ2進の単位）、
 * それ以外は数だけを書く。`compact`は幅の狭い表のセル（有効数字4桁、大きな数は「120万」）。
 */
export function formatMetricNumber(key: string, value: number, { compact = false }: { compact?: boolean } = {}): string {
  const unit = classifySystemMetricKey(key)?.unit ?? 'value';
  const number = compact ? formatCompactNumber : formatNumber;
  return formatWithUnit(unit, value, number);
}

const unitSuffixes: Partial<Record<SystemMetricUnit, string>> = {
  percent: '%',
  celsius: ' °C',
  watts: ' W',
};

function formatWithUnit(unit: SystemMetricUnit, value: number, number: (value: number) => string): string {
  if (unit === 'bytes') return formatBytes(value);
  if (unit === 'bytes_per_second') return `${formatBytes(value)}/s`;
  return `${number(value)}${unitSuffixes[unit] ?? ''}`;
}
