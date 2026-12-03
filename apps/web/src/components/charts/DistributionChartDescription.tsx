import type { ChartLegendEntry } from './ChartLegend';
import type { CategoryBarRow, DistributionBarChart } from '../../lib/distributionBars';
import { formatTickNumber } from '../../lib/chartTicks';
import { distributionsTextTemplates } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';
import { joinSentences } from '../../i18n/textJoining';

// スクリーンリーダーに読ませる対象とカテゴリの数。図は最大8対象・100カテゴリを描くが、要約は
// 先頭だけにして、残りは図の操作（↑↓）で読めるようにする。
const SUMMARIZED_SOURCE_COUNT = 3;
const SUMMARIZED_CATEGORY_COUNT = 5;

/**
 * スクリーンリーダーが図の名前の後に読む説明（aria-describedby）。対象ごとに、並びの先頭の
 * カテゴリとその値、ヒストグラムなら最も値の大きい区間。画面では隠す。
 */
export function DistributionChartDescription({
  id,
  chart,
  sources,
  rowLabel,
  formatValue,
}: {
  id: string;
  chart: DistributionBarChart;
  sources: readonly ChartLegendEntry[];
  rowLabel: (row: CategoryBarRow) => string;
  formatValue: (value: number) => string;
}) {
  useLocale();
  const sentences = sources.slice(0, SUMMARIZED_SOURCE_COUNT).flatMap((source, index) => {
    if (chart.kind === 'categorical') {
      const items = chart.rows.flatMap((row) => {
        const value = row.values[index];
        return value === null || value === undefined
          ? []
          : [distributionsTextTemplates.categoryValue(rowLabel(row), formatValue(value))];
      });
      return items.length
        ? [distributionsTextTemplates.barsSummary(source.label, items.slice(0, SUMMARIZED_CATEGORY_COUNT))]
        : [];
    }
    const series = chart.series[index];
    if (!series?.values.length) return [];
    const peak = series.values.indexOf(Math.max(...series.values));
    const range = distributionsTextTemplates.binRange(
      formatTickNumber(series.edges[peak]!),
      formatTickNumber(series.edges[peak + 1]!),
    );
    return [
      distributionsTextTemplates.barsSummary(source.label, [
        distributionsTextTemplates.categoryValue(range, formatValue(series.values[peak]!)),
      ]),
    ];
  });
  return (
    <p id={id} className="sr-only">
      {joinSentences(sentences)}
    </p>
  );
}
