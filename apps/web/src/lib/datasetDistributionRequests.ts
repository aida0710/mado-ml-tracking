import type { Distribution, DistributionCombine, DistributionContent } from '@mmt/contracts';
import { DISTRIBUTION_CHART_MAX_SOURCES } from './distributionBars';
import type { DistributionRequestPlan } from './distributionPanelRequests';

// データセットのバージョンの分布の画面が頼むもの。選んだバージョンの記録は一覧の応答にあるので、
// ほかのバージョンと比べるときと、作成元のRunの分布を出すときだけ要求する。

/** 選んだバージョンと並べられるほかのバージョンの数。図は1つに8つの対象まで描く。 */
export const DATASET_COMPARE_MAX_VERSIONS = DISTRIBUTION_CHART_MAX_SOURCES - 1;

/** 評価値（score）は足し合わせないので、合計を選んでもバージョンごとに並べる。 */
export const isSummable = (content: DistributionContent): boolean =>
  content.kind === 'histogram' || content.valueType === 'amount';

export const datasetDistributionCombine = (content: DistributionContent, isSummed: boolean): DistributionCombine =>
  isSummed && isSummable(content) ? 'sum' : 'none';

/**
 * ほかのバージョンと比べるときの、keyごとの要求（計画のidはkey）。比べないときは要求しない。
 * 対象は選んだバージョンを先頭に、選んだ順で並べる（図の色と棒の順）。
 */
export function planDatasetComparison({
  distributions,
  versionId,
  compareVersionIds,
  isSummed,
}: {
  distributions: readonly Distribution[];
  versionId: string;
  compareVersionIds: readonly string[];
  isSummed: boolean;
}): DistributionRequestPlan[] {
  if (!compareVersionIds.length) return [];
  const datasetVersionIds = [versionId, ...compareVersionIds.slice(0, DATASET_COMPARE_MAX_VERSIONS)];
  return distributions.map((distribution) => ({
    id: distribution.key,
    kind: 'query',
    request: { datasetVersionIds, key: distribution.key, combine: datasetDistributionCombine(distribution, isSummed) },
  }));
}

/** 作成元のRunの、keyごとの最新の分布の要求（計画のidはkey）。 */
export const planLatestRunDistributions = (runId: string, keys: readonly string[]): DistributionRequestPlan[] =>
  keys.map((key) => ({ id: key, kind: 'query', request: { runIds: [runId], key, combine: 'none' } }));
