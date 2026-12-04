/** Runの詳細のタブ（`?tab=`の値）。並びは画面の並び。 */
export const RUN_DETAIL_TABS = [
  'metrics',
  'media',
  'artifacts',
  'checkpoints',
  'trainingData',
  'systemMetrics',
  'logs',
  'details',
  'executionSnapshot',
] as const;
export type RunDetailTab = (typeof RUN_DETAIL_TABS)[number];
