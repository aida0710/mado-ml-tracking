import { useState } from 'react';
import type { ChartXAxis, LineChartPanelConfig, MetricXRange } from '@mmt/contracts';
import { MetricsChart } from './MetricsChart';
import type { MetricsChartMarker, MetricsChartSeries } from './chartProps';
import type { ChartPanelViewSettings } from './ChartPanelEditor';
import { ErrorNotice, Loading } from '../Feedback';
import { useChartPanelData, type ChartPlanData, type ChartRunSource } from '../../hooks/useChartPanelData';
import type { QueryState } from '../../hooks/useQuery';
import { chartRequestPlanId, planChartRequests } from '../../lib/chartPanelRequests';
import { groupChartSeries, runChartSeries, seriesForMetricKeys } from '../../lib/metricSeries';
import { chartValueUnit } from '../../lib/systemMetricKeys';

/**
 * 線のパネルの図。グリッドで共有する応答（`shared`）があればそれを描き、無いときやズームした
 * ときは自分で取得する。
 */
export function LineChartPanelContent({
  projectId,
  config,
  source,
  runLabels,
  live,
  shared,
  groupingEnabled,
  view,
  zoom,
  onZoom,
  markersFor,
  height,
}: {
  projectId: string;
  config: LineChartPanelConfig;
  source: ChartRunSource;
  runLabels: Readonly<Record<string, string>>;
  live: boolean;
  shared: QueryState<Record<string, ChartPlanData>> | undefined;
  groupingEnabled: boolean;
  view: ChartPanelViewSettings;
  zoom: MetricXRange | null;
  onZoom: (range: MetricXRange | null) => void;
  markersFor: ((xAxis: ChartXAxis) => MetricsChartMarker[]) | undefined;
  height: number;
}) {
  const planId = chartRequestPlanId(config, groupingEnabled);
  const ownFetch = zoom !== null || shared === undefined;
  const own = useChartPanelData({
    projectId,
    source,
    plans: ownFetch ? planChartRequests([config], groupingEnabled) : [],
    ...(zoom ? { xRange: zoom } : {}),
    live,
  });
  const query = ownFetch ? own : shared!;
  // ズームした範囲を読み込む間も、図は描いていた線を描き続ける。読み込み中の表示に替えると
  // 図がアンマウントされてズームを忘れ、リセットする手段も無くなる。
  const [lastDrawn, setLastDrawn] = useState<{ planId: string; data: ChartPlanData } | null>(null);
  const fetched = query.value?.[planId];
  if (fetched && (lastDrawn?.planId !== planId || lastDrawn.data !== fetched))
    setLastDrawn({ planId, data: fetched });
  const data =
    fetched ?? (query.loading && lastDrawn?.planId === planId ? lastDrawn.data : undefined);

  if (query.error) return <ErrorNotice message={query.error} retry={query.reload} />;
  if (!data) return <Loading />;
  return (
    <MetricsChart
      series={toChartSeries(data, config.metricKeys, runLabels)}
      styleIds={source.runIds}
      xAxis={config.xAxis}
      xScale={view.xScale}
      yScale={config.yScale}
      valueUnit={chartValueUnit(config.metricKeys)}
      smoothing={config.smoothing}
      showRange={config.showRange}
      showRaw={view.showRaw}
      markers={markersFor?.(config.xAxis) ?? []}
      height={height}
      onZoom={onZoom}
    />
  );
}

/** 1つのパネルの線（lib/metricSeriesのseriesForMetricKeys）。 */
function toChartSeries(
  data: ChartPlanData,
  keys: readonly string[],
  runLabels: Readonly<Record<string, string>>,
): MetricsChartSeries[] {
  return seriesForMetricKeys(keys, (key) =>
    data.kind === 'series' ? runChartSeries(data.series, key, runLabels) : groupChartSeries(data.groups, key),
  );
}
