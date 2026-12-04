import { useMemo } from 'react';
import type { Run } from '@mmt/contracts';
import { Loading } from '../Feedback';
import { ChartPanelGrid } from '../charts/ChartPanelGrid';
import { useChartDistributionOptions } from '../../hooks/useChartDistributionOptions';
import { useChartPanelLayout } from '../../hooks/useChartPanelLayout';
import { createDefaultLayout } from '../../lib/chartPanelLayout';
import { getRunChartKeys } from '../../lib/runChartKeys';
import { useLocale } from '../../i18n/useLocale';

/**
 * 比べるすべてのRunをパネルごとに重ねて描く。パネルごとにRunをグループにできる。分布はRunごとの
 * 棒を並べ、分布のkeyが届くまでは既定の配置を作らない。
 */
export function ComparisonCharts({ projectId, runs }: { projectId: string; runs: Run[] }) {
  useLocale();
  const keys = useMemo(() => getRunChartKeys(runs), [runs]);
  const selection = useMemo(() => ({ runIds: runs.map((run) => run.id) }), [runs]);
  const live = runs.some((run) => run.status === 'running');
  const { distributions, distributionKeys, isLoading } = useChartDistributionOptions({
    projectId,
    selection,
    defaultCombine: 'none',
    live,
  });
  const defaultLayout = useMemo(
    () =>
      createDefaultLayout({
        metricKeys: keys.metricKeys,
        distributionKeys,
        createId: (index) => `default-${index}`,
      }),
    [keys.metricKeys, distributionKeys],
  );
  const { layout, isCustomized, updateLayout, resetLayout } = useChartPanelLayout(
    projectId,
    'compare',
    defaultLayout,
  );
  if (isLoading && !isCustomized) return <Loading />;
  return (
    <ChartPanelGrid
      projectId={projectId}
      layout={layout}
      source={selection}
      runLabels={Object.fromEntries(runs.map((run) => [run.id, run.name]))}
      live={live}
      metricKeys={keys.metricKeys}
      distributions={distributions}
      grouping={keys}
      onLayoutChange={updateLayout}
      {...(isCustomized ? { onResetLayout: resetLayout } : {})}
    />
  );
}
