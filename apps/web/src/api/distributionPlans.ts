import { DISTRIBUTION_HISTORY_DEFAULT_STEPS } from '@mmt/contracts';
import { distributionsApi } from './distributions';
import type { DistributionRequestPlan } from '../lib/distributionPanelRequests';
import type { DistributionResult } from '../lib/distributionResult';

/**
 * 分布のパネルの1つの要求の結果。失敗はその要求のパネルだけに出すので、ほかの要求を止めずに
 * ここに持つ（評価値のkeyを合計しようとした422など）。
 */
export type DistributionPlanData = DistributionResult | { kind: 'failed'; failure: unknown };

/** 1つの要求の分布。推移は図の横幅で読み分けられるstepの数（DISTRIBUTION_HISTORY_DEFAULT_STEPS）まで。 */
export async function loadDistributionPlan(
  projectId: string,
  plan: DistributionRequestPlan,
  signal: AbortSignal,
): Promise<DistributionResult> {
  if (plan.kind === 'history')
    return {
      kind: 'history',
      history: await distributionsApi.history(
        projectId,
        { runId: plan.runId, key: plan.key, maxSteps: DISTRIBUTION_HISTORY_DEFAULT_STEPS },
        signal,
      ),
    };
  return { kind: 'query', queryResult: await distributionsApi.query(projectId, plan.request, signal) };
}

/** 要求ごとの結果（計画のidがキー）。止めた読み込みは、呼び出し側が捨てられるようそのまま投げる。 */
export async function loadDistributionPlans(
  projectId: string,
  plans: readonly DistributionRequestPlan[],
  signal: AbortSignal,
): Promise<Record<string, DistributionPlanData>> {
  const loaded = await Promise.all(
    plans.map(async (plan): Promise<[string, DistributionPlanData]> => {
      try {
        return [plan.id, await loadDistributionPlan(projectId, plan, signal)];
      } catch (failure) {
        if (signal.aborted) throw failure;
        return [plan.id, { kind: 'failed', failure }];
      }
    }),
  );
  return Object.fromEntries(loaded);
}
