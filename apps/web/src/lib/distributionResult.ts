import type { DistributionHistory, DistributionQueryResult } from '@mmt/contracts';

/** 取得した分布。棒グラフはqueryの結果、推移は1つのRunの記録。 */
export type DistributionResult =
  | { kind: 'query'; queryResult: DistributionQueryResult }
  | { kind: 'history'; history: DistributionHistory };
