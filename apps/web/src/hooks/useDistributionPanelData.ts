import { loadDistributionPlans } from '../api/distributionPlans';
import type { DistributionRequestPlan } from '../lib/distributionPanelRequests';
import { EXECUTION_POLL_MS, useQuery } from './useQuery';

/** 分布のパネルの要求ごとに1つの結果（計画のidがキー）。描いているRunのどれかが実行中の間はポーリングする。 */
export function useDistributionPanelData({
  projectId,
  plans,
  live,
}: {
  projectId: string;
  plans: readonly DistributionRequestPlan[];
  live: boolean;
}) {
  const key = plans.length ? JSON.stringify(['distribution-panels', projectId, plans]) : null;
  return useQuery({
    key,
    load: (signal) => loadDistributionPlans(projectId, plans, signal),
    pollMs: live ? EXECUTION_POLL_MS : undefined,
  });
}
