import type { DistributionChartPanelConfig, DistributionHistory } from '@mmt/contracts';
import { ChartNotes } from './ChartNotes';
import { DistributionChart } from './DistributionChart';
import { MetricsChart } from './MetricsChart';
import { Empty } from '../Feedback';
import { DEFAULT_PANEL_SMOOTHING } from '../../lib/chartPanelLayout';
import { buildCategoryLines } from '../../lib/distributionLines';
import type { DistributionResult } from '../../lib/distributionResult';
import { distributionQuerySources } from '../../lib/distributionSources';
import { distributionsText, distributionsTextTemplates } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

/**
 * パネルの設定で、取得した分布を描く。図のグリッドのパネルとレポートの埋め込み（最新・スナップショット）
 * が同じ描き方をする。
 */
export function DistributionResultView({
  config,
  distribution,
  sourceLabels,
  styleIds,
  height,
}: {
  config: Pick<
    DistributionChartPanelConfig,
    'combine' | 'sort' | 'maxCategories' | 'valueMode' | 'xAxis'
  >;
  distribution: DistributionResult;
  /** 対象（Run・DatasetVersion）のidごとの名前。無いものはidで出す。 */
  sourceLabels: Readonly<Record<string, string>>;
  /** 色を決める順のid（ページのRun、または並べたバージョン）。 */
  styleIds?: readonly string[];
  height: number;
}) {
  useLocale();
  if (distribution.kind === 'history')
    return <CategoryTrend config={config} history={distribution.history} height={height} />;
  const { queryResult } = distribution;
  return (
    <DistributionChart
      sources={distributionQuerySources(queryResult, {
        sourceLabel: (sourceId) => sourceLabels[sourceId] ?? sourceId,
        allGroupLabel:
          config.combine === 'sum' ? distributionsText.combinedAllSum : distributionsText.combinedAllMean,
        groupLabel:
          config.combine === 'sum' ? distributionsTextTemplates.combinedGroupSum : distributionsTextTemplates.combinedGroupMean,
      })}
      {...(styleIds ? { styleIds } : {})}
      unit={queryResult.unit}
      sort={config.sort}
      maxCategories={config.maxCategories}
      valueMode={config.valueMode}
      height={height}
      unitsDiffer={queryResult.unitsDiffer}
      excluded={queryResult.excluded}
    />
  );
}

/** 1つのRunのカテゴリごとの推移。線はメトリクスの図（MetricsChart）で描く。 */
function CategoryTrend({
  config,
  history,
  height,
}: {
  config: Pick<DistributionChartPanelConfig, 'maxCategories' | 'valueMode' | 'xAxis'>;
  history: DistributionHistory;
  height: number;
}) {
  if (history.kind === 'histogram') return <Empty>{distributionsText.linesHistogram}</Empty>;
  const lines = buildCategoryLines(history.points, {
    maxCategories: config.maxCategories,
    valueMode: config.valueMode,
    xAxis: config.xAxis,
    otherLabel: distributionsTextTemplates.otherCategories,
  });
  if (!lines) return <Empty>{distributionsText.chartEmpty}</Empty>;
  const notes = [
    history.unit && lines.valueMode === 'value' ? distributionsTextTemplates.valueUnit(history.unit) : null,
    lines.isShareUnavailable ? distributionsText.shareUnavailable : null,
    lines.omittedCount > 0 ? distributionsTextTemplates.omittedCategories(lines.omittedCount) : null,
    history.sampled ? distributionsTextTemplates.historySampled(history.points.length, history.totalSteps) : null,
  ].filter((note): note is string => note !== null);
  return (
    <>
      <MetricsChart
        series={lines.series}
        xAxis={{ kind: config.xAxis }}
        yScale="linear"
        valueUnit={lines.valueMode === 'share' ? 'percent' : 'number'}
        smoothing={DEFAULT_PANEL_SMOOTHING}
        showRange={false}
        showRaw={false}
        height={height}
      />
      <ChartNotes notes={notes} />
    </>
  );
}
