import type { DistributionChartPanelConfig } from '@mmt/contracts';
import { DistributionResultView } from './DistributionResultView';
import { Empty, ErrorNotice, Loading } from '../Feedback';
import type { DistributionPlanData } from '../../api/distributionPlans';
import { useDistributionPanelData } from '../../hooks/useDistributionPanelData';
import type { QueryState } from '../../hooks/useQuery';
import {
  planDistributionRequest,
  type DistributionRunSource,
} from '../../lib/distributionPanelRequests';
import { formatErrorMessage } from '../../lib/errorMessage';
import { distributionsText } from '../../i18n/distributions';
import { useLocale } from '../../i18n/useLocale';

/**
 * 分布のパネルの図。グリッドで共有する応答（`shared`）があればそれを描き、無ければ自分で取得する。
 * 要求の失敗（評価値のkeyの合計など）はこのパネルだけに出す。
 */
export function DistributionChartPanelContent({
  projectId,
  config,
  source,
  runLabels,
  live,
  shared,
  groupingEnabled,
  height,
}: {
  projectId: string;
  config: DistributionChartPanelConfig;
  source: DistributionRunSource;
  runLabels: Readonly<Record<string, string>>;
  live: boolean;
  shared: QueryState<Record<string, DistributionPlanData>> | undefined;
  groupingEnabled: boolean;
  height: number;
}) {
  useLocale();
  const plan = planDistributionRequest(config, source, groupingEnabled);
  const own = useDistributionPanelData({
    projectId,
    plans: plan && shared === undefined ? [plan] : [],
    live,
  });
  const query = shared ?? own;
  if (!plan)
    return (
      <Empty>{config.display === 'lines' ? distributionsText.linesNeedOneRun : distributionsText.chartEmpty}</Empty>
    );
  if (query.error) return <ErrorNotice message={query.error} retry={query.reload} />;
  const planData = query.value?.[plan.id];
  if (!planData) return <Loading />;
  if (planData.kind === 'failed')
    return <ErrorNotice message={formatErrorMessage(planData.failure)} retry={query.reload} />;
  return (
    <DistributionResultView
      config={config}
      distribution={planData}
      sourceLabels={runLabels}
      styleIds={source.runIds}
      height={height}
    />
  );
}
