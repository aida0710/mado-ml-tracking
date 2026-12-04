import { formatCompactNumber, formatValue } from '../lib/format';
import { formatMetricNumber } from '../lib/metricNumberFormat';
import { useLocale } from '../i18n/useLocale';

/** 表のセルの値。メトリクスの列では`metricKey`を渡し、キーの単位（バイトなど）で書く。 */
export function CompactValue({ value, metricKey }: { value: unknown; metricKey?: string }) {
  useLocale();
  const shown =
    typeof value !== 'number'
      ? formatValue(value)
      : metricKey === undefined
        ? formatCompactNumber(value)
        : formatMetricNumber(metricKey, value, { compact: true });
  return (
    <span className="compact-value" title={formatValue(value)}>
      {shown}
    </span>
  );
}
