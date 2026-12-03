import type { DistributionKeySummary, DistributionValueType } from '@mmt/contracts';

/** 分布のkeyの名前（一度ずつ、key順）。種類の違う記録が同じkeyにあっても、パネルは1つにする。 */
export const distributionKeyNames = (summaries: readonly DistributionKeySummary[]): string[] =>
  [...new Set(summaries.map((summary) => summary.key))].sort((left, right) => left.localeCompare(right));

/** そのkeyの記録がヒストグラムだけか。推移（カテゴリごとの線）はカテゴリの分布にしか描けない。 */
export const isHistogramOnlyKey = (summaries: readonly DistributionKeySummary[], key: string): boolean => {
  const kinds = summaries.filter((summary) => summary.key === key).map((summary) => summary.kind);
  return kinds.length > 0 && kinds.every((kind) => kind === 'histogram');
};

/** そのkeyのカテゴリの記録の値の意味（量か評価値か）。カテゴリの記録が無ければnull。 */
export const distributionValueTypeOf = (
  summaries: readonly DistributionKeySummary[],
  key: string,
): DistributionValueType | null =>
  summaries.find((summary) => summary.key === key && summary.kind === 'categorical')?.valueType ?? null;
