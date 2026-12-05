import { SeriesSwatch } from './SeriesSwatch';
import { valueBarSpans, type SingleValueRow } from '../../lib/chartSingleValues';
import { useLocale } from '../../i18n/useLocale';
import { textTemplates } from '../../i18n/catalog';

/**
 * 1回しか記録していないメトリクスの、系列ごとの値の横棒。名前と値を文字で出すので凡例は要らず、
 * 読み上げも各行の名前と値を読む。棒は値の大小を見比べるための飾り。行が図の高さに入りきらなければ
 * 図の中でスクロールする。
 */
export function MetricValueBars({
  rows,
  formatValue,
  height,
}: {
  rows: readonly SingleValueRow[];
  formatValue: (value: number) => string;
  /** 折れ線の図と同じ高さ。パネルの大きさを変えない。 */
  height: number;
}) {
  useLocale();
  const spans = valueBarSpans(rows.map((row) => row.value));
  return (
    <div className="metric-value-bars" style={{ height }}>
      <ul aria-label={textTemplates.chartAriaLabel(rows.length)}>
        {rows.map((row, index) => {
          const span = spans[index]!;
          return (
            <li key={row.id}>
              <span className="metric-value-bar-label" title={row.label}>
                <SeriesSwatch color={row.color} dashPattern={row.dashPattern} kind={row.kind} />
                <span>{row.label}</span>
              </span>
              <span className="metric-value-bar-track" aria-hidden="true">
                <span
                  className="metric-value-bar"
                  style={{
                    left: `${span.start * 100}%`,
                    width: `${span.length * 100}%`,
                    background: row.color,
                  }}
                />
              </span>
              <span className="metric-value-bar-value">{formatValue(row.value)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
