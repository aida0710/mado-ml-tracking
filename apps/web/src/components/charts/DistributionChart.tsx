import { useId, useMemo, useState } from 'react';
import type { DistributionExclusionReason, DistributionPanelSort } from '@mmt/contracts';
import { useDocumentTheme } from '@mado/design-system/react';
import { CategoryBarPlot } from './CategoryBarPlot';
import { ChartLegend, type ChartLegendEntry } from './ChartLegend';
import { ChartNotes } from './ChartNotes';
import { DistributionChartDescription } from './DistributionChartDescription';
import { HistogramPlot } from './HistogramPlot';
import { Empty } from '../Feedback';
import {
  buildDistributionBars,
  DISTRIBUTION_CHART_MAX_SOURCES,
  maxBarValue,
  type CategoryBarRow,
  type DistributionChartSource,
  type DistributionValueMode,
} from '../../lib/distributionBars';
import { formatNumber, formatPercent } from '../../lib/format';
import { chooseStyleIds, distinctSeriesStyles } from '../../lib/seriesColors';
import { distributionsText, distributionsTextTemplates } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

const EXCLUSION_TEXT: Record<DistributionExclusionReason, (count: number) => string> = {
  missing: (count) => distributionsTextTemplates.excludedMissing(count),
  kind_mismatch: (count) => distributionsTextTemplates.excludedKindMismatch(count),
  value_type_mismatch: (count) => distributionsTextTemplates.excludedValueTypeMismatch(count),
  edges_mismatch: (count) => distributionsTextTemplates.excludedEdgesMismatch(count),
};

export interface DistributionChartProps {
  /** 描く順の対象。DISTRIBUTION_CHART_MAX_SOURCESを超えた分は描かず、その数を一文で出す。 */
  sources: readonly DistributionChartSource[];
  /** 色を決める順のid（MetricsChartProps.styleIds）。同じRunをページのどの図でも同じ色にする。 */
  styleIds?: readonly string[];
  unit: string | null;
  sort: DistributionPanelSort;
  maxCategories: number;
  valueMode: DistributionValueMode;
  /** プロットの高さ（ピクセル）。横棒は行が入りきらなければこの中でスクロールする。 */
  height: number;
  /** 結果に入った記録に、最初の記録と違う単位がある（queryのunitsDiffer）。 */
  unitsDiffer?: boolean;
  /** 結果から外した対象（queryのexcluded）。 */
  excluded?: readonly { reason: DistributionExclusionReason }[];
}

/**
 * 分布（Distribution）の図。カテゴリは横棒、ヒストグラムは区間の棒。データは渡されたものだけを
 * 描く（自分では取得しない）。色と凡例、ツールチップ、キーボードの操作はメトリクスの図と同じ作り。
 */
export function DistributionChart({
  sources,
  styleIds,
  unit,
  sort,
  maxCategories,
  valueMode,
  height,
  unitsDiffer = false,
  excluded = [],
}: DistributionChartProps) {
  useLocale();
  const theme = useDocumentTheme();
  const summaryId = useId();
  const [hiddenIds, setHiddenIds] = useState<ReadonlySet<string>>(new Set());
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const drawn = useMemo(() => sources.slice(0, DISTRIBUTION_CHART_MAX_SOURCES), [sources]);
  const chart = useMemo(
    () => buildDistributionBars(drawn, { sort, maxCategories, valueMode }),
    [drawn, sort, maxCategories, valueMode],
  );
  const entries = useMemo((): ChartLegendEntry[] => {
    const styles = distinctSeriesStyles(chooseStyleIds(drawn.map((source) => source.id), styleIds), theme);
    // 重ねたヒストグラムの輪郭だけが線種を使う。棒は色で見分ける。
    const usesDashes = chart?.kind === 'histogram' && drawn.length > 1;
    return drawn.map((source) => {
      const style = styles.get(source.id)!;
      return {
        id: source.id,
        label: source.label,
        kind: source.combined ? 'group' : 'run',
        color: style.color,
        dashPattern: usesDashes ? style.dashPattern : null,
      };
    });
  }, [drawn, styleIds, theme, chart?.kind]);
  const visibleIndexes = useMemo(
    () => new Set(entries.flatMap((entry, index) => (hiddenIds.has(entry.id) ? [] : [index]))),
    [entries, hiddenIds],
  );
  if (!chart) return <Empty>{distributionsText.chartEmpty}</Empty>;

  const drawnValueMode = chart.kind === 'categorical' ? chart.valueMode : valueMode;
  const formatValue = drawnValueMode === 'share' ? formatPercent : formatNumber;
  const valueUnit = drawnValueMode === 'share' ? 'percent' : 'number';
  const maxValue = maxBarValue(chart, visibleIndexes);
  const allZero = maxBarValue(chart, new Set(entries.map((_, index) => index))) === 0;
  const rowLabel = (row: CategoryBarRow) =>
    row.isOther ? distributionsTextTemplates.otherCategories(row.foldedCount) : row.label;
  const hiddenSourceCount = sources.length - drawn.length;
  const exclusionCounts = new Map<DistributionExclusionReason, number>();
  for (const { reason } of excluded) exclusionCounts.set(reason, (exclusionCounts.get(reason) ?? 0) + 1);
  const notes = [
    unit && drawnValueMode === 'value' ? distributionsTextTemplates.valueUnit(unit) : null,
    unitsDiffer ? distributionsText.unitsDiffer : null,
    allZero ? distributionsText.allZero : null,
    chart.kind === 'categorical' && chart.isShareUnavailable ? distributionsText.shareUnavailable : null,
    chart.kind === 'categorical' && chart.omittedCount > 0
      ? distributionsTextTemplates.omittedCategories(chart.omittedCount)
      : null,
    hiddenSourceCount > 0
      ? drawn[0]?.combined
        ? distributionsTextTemplates.hiddenGroups(hiddenSourceCount)
        : distributionsTextTemplates.hiddenSources(hiddenSourceCount)
      : null,
    exclusionCounts.size
      ? distributionsTextTemplates.excludedSources(
          [...exclusionCounts].map(([reason, count]) => EXCLUSION_TEXT[reason](count)),
        )
      : null,
  ].filter((note): note is string => note !== null);

  return (
    <div className="metrics-chart distribution-chart">
      {/* メトリクスの図と同じく、対象が1つでも出す。記録の無い対象を除いたとき、残った棒が何かを示す。
          まとめた対象の名前は合計か平均かを含むので（distributionQuerySources）、添え字は付けない。 */}
      {entries.length > 0 && (
        <ChartLegend
          lines={entries}
          hiddenIds={hiddenIds}
          groupSuffix=""
          onToggle={(id) =>
            setHiddenIds((current) => {
              const next = new Set(current);
              if (!next.delete(id)) next.add(id);
              return next;
            })
          }
          onHighlight={setHighlightedId}
          onShowAll={() => setHiddenIds(new Set())}
        />
      )}
      {chart.kind === 'categorical' ? (
        chart.rows.length ? (
          <CategoryBarPlot
            chart={chart}
            sources={entries}
            visibleIndexes={visibleIndexes}
            highlightedId={highlightedId}
            maxValue={maxValue}
            maxHeight={height}
            valueUnit={valueUnit}
            formatValue={formatValue}
            rowLabel={rowLabel}
            ariaLabel={distributionsTextTemplates.barsAriaLabel(chart.rows.length, entries.length)}
            describedBy={summaryId}
          />
        ) : (
          <Empty>{distributionsText.chartEmpty}</Empty>
        )
      ) : (
        <HistogramPlot
          chart={chart}
          sources={entries}
          visibleIndexes={visibleIndexes}
          highlightedId={highlightedId}
          height={height}
          valueUnit={valueUnit}
          formatValue={formatValue}
          ariaLabel={distributionsTextTemplates.histogramAriaLabel(
            Math.max(0, (chart.series[0]?.edges.length ?? 1) - 1),
            entries.length,
          )}
          describedBy={summaryId}
        />
      )}
      <DistributionChartDescription
        id={summaryId}
        chart={chart}
        sources={entries}
        rowLabel={rowLabel}
        formatValue={formatValue}
      />
      <ChartNotes notes={notes} />
    </div>
  );
}
