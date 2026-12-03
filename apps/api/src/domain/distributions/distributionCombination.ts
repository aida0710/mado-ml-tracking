import type {
  CategoricalDistributionContent,
  CombinedDistributionCategory,
  HistogramDistributionContent,
} from '@mmt/contracts';

/** 対象（Run・DatasetVersion）をまとめる方法。`none`はまとめない。 */
export type DistributionAggregation = 'sum' | 'mean';

/**
 * カテゴリの分布をまとめる。ラベルは対象の和集合で、最初に現れた順に並べる（並べ替えは画面が
 * 行う）。合計は記録の無い対象を0として足し、平均はそのラベルを記録した対象の数で割る。
 * `sourceCount`はそのラベルを記録した対象の数。
 */
export function combineCategories(
  contents: readonly Pick<CategoricalDistributionContent, 'categories'>[],
  aggregation: DistributionAggregation,
): CombinedDistributionCategory[] {
  const combined = new Map<string, CombinedDistributionCategory>();
  for (const content of contents)
    for (const { label, value } of content.categories) {
      const category = combined.get(label);
      if (category) {
        category.value += value;
        category.sourceCount += 1;
      } else combined.set(label, { label, value, sourceCount: 1 });
    }
  const categories = [...combined.values()];
  if (aggregation === 'mean')
    for (const category of categories) category.value /= category.sourceCount;
  return categories;
}

/**
 * 区間（`edges`）が同じヒストグラムを区間ごとにまとめる。区間が同じことは呼び出し側が確かめる
 * （違う対象は`edges_mismatch`として外す）。
 */
export function combineHistograms(
  contents: readonly Pick<HistogramDistributionContent, 'edges' | 'values'>[],
  aggregation: DistributionAggregation,
): { edges: number[]; values: number[]; sourceCount: number } {
  const [first] = contents;
  if (!first) throw new Error('combineHistograms needs at least one histogram');
  const values = first.values.map((_, bin) =>
    contents.reduce((total, content) => total + content.values[bin]!, 0),
  );
  return {
    edges: [...first.edges],
    values:
      aggregation === 'mean' ? values.map((value) => value / contents.length) : values,
    sourceCount: contents.length,
  };
}

/** 区間の端がすべて同じか。合計・平均で同じ区間として足せるのはこのときだけ。 */
export function haveSameEdges(left: readonly number[], right: readonly number[]): boolean {
  return left.length === right.length && left.every((edge, index) => edge === right[index]);
}
