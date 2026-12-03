import {
  DISTRIBUTION_QUERY_MAX_SOURCES,
  type ChartPanelConfig,
  type DistributionChartPanelConfig,
  type DistributionQueryRequest,
  type RunSearchRequest,
} from '@mmt/contracts';

// 分布のパネルの要求。同じ要求のパネル（同じkey・まとめ方・グループ化）は1つの応答を共有する。
// 並び・本数・割合は応答を描くときに決めるので、要求には含めない。

/** パネルが描くRun。`search`があれば、まとめるパネル（合計・平均）はそれを送り、検索全体をまとめる。 */
export interface DistributionRunSource {
  runIds: readonly string[];
  search?: Omit<RunSearchRequest, 'limit' | 'cursor'>;
}

export type DistributionRequestPlan =
  | { id: string; kind: 'query'; request: DistributionQueryRequest }
  | { id: string; kind: 'history'; runId: string; key: string };

/**
 * パネルを描くのに要る1つの要求。描けないとき（推移でRunが1つでない、対象が無い）はnull。
 * `groupingEnabled`が無いところ（Runが1つ）は、保存したパネルのグループ化を送らない。
 */
export function planDistributionRequest(
  panel: DistributionChartPanelConfig,
  source: DistributionRunSource,
  groupingEnabled: boolean,
): DistributionRequestPlan | null {
  const key = panel.distributionKey;
  if (panel.display === 'lines') {
    const [runId] = source.runIds;
    if (source.runIds.length !== 1 || !runId) return null;
    return { id: JSON.stringify(['history', runId, key]), kind: 'history', runId, key };
  }
  // Runごとの棒は先頭の数件しか描かないが、どのRunに記録があるかを知るため上限まで頼む。
  const runIds = source.runIds.slice(0, DISTRIBUTION_QUERY_MAX_SOURCES);
  const isCombined = panel.combine !== 'none';
  const groupBy = isCombined && groupingEnabled ? panel.groupBy : undefined;
  const selection =
    isCombined && source.search ? { search: source.search } : runIds.length ? { runIds } : null;
  if (!selection) return null;
  const request: DistributionQueryRequest = {
    ...selection,
    key,
    combine: panel.combine,
    ...(groupBy ? { groupBy } : {}),
  };
  return { id: JSON.stringify(['query', request]), kind: 'query', request };
}

/** ページの分布のパネルの要求。同じ要求は1つにまとめる。 */
export function planDistributionRequests(
  panels: readonly ChartPanelConfig[],
  source: DistributionRunSource,
  groupingEnabled: boolean,
): DistributionRequestPlan[] {
  const plans = new Map<string, DistributionRequestPlan>();
  for (const panel of panels) {
    if (panel.kind !== 'distribution') continue;
    const plan = planDistributionRequest(panel, source, groupingEnabled);
    if (plan) plans.set(plan.id, plan);
  }
  return [...plans.values()];
}
