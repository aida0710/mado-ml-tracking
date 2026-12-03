import { DISTRIBUTION_GROUP_ALL, type DistributionContent } from '@mmt/contracts';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../errors.js';
import {
  assembleDistributionQuery,
  type DistributionQueryAssemblyInput,
  type SourceDistributionRecord,
} from './distributionQueryAssembly.js';

const TIMESTAMP = '2026-01-01T00:00:00.000Z';

function record(
  sourceId: string,
  content: DistributionContent,
  options: { unit?: string | null; step?: number | null } = {},
): SourceDistributionRecord {
  return { sourceId, step: options.step ?? 0, timestamp: TIMESTAMP, unit: options.unit ?? 'hours', content };
}

const amounts = (categories: Record<string, number>): DistributionContent => ({
  kind: 'categorical',
  valueType: 'amount',
  categories: Object.entries(categories).map(([label, value]) => ({ label, value })),
});
const scores = (categories: Record<string, number>): DistributionContent => ({
  ...(amounts(categories) as Extract<DistributionContent, { kind: 'categorical' }>),
  valueType: 'score',
});
const histogram = (edges: number[], values: number[]): DistributionContent => ({
  kind: 'histogram',
  edges,
  values,
});

function assemble(
  records: SourceDistributionRecord[],
  options: Partial<DistributionQueryAssemblyInput> & { sourceIds: string[] },
) {
  return assembleDistributionQuery({
    key: 'language_hours',
    records: new Map(records.map((item) => [item.sourceId, item])),
    combine: 'none',
    groups: [{ groupKey: DISTRIBUTION_GROUP_ALL, label: '', sourceIds: options.sourceIds }],
    ...options,
  });
}

describe('分布のqueryの組み立て', () => {
  it('対象ごとの記録を要求の順に返し、無い対象はmissing、種類の違う対象はkind_mismatch', () => {
    const result = assemble(
      [
        record('b', amounts({ ja: 1 })),
        record('a', amounts({ en: 2 })),
        record('c', histogram([0, 1], [3])),
      ],
      { sourceIds: ['missing-run', 'b', 'c', 'a'] },
    );
    expect(result).toMatchObject({ kind: 'categorical', unit: 'hours', unitsDiffer: false, groups: [] });
    expect(result.sources.map((source) => source.sourceId)).toEqual(['b', 'a']);
    expect(result.excluded).toEqual([
      { sourceId: 'missing-run', reason: 'missing' },
      { sourceId: 'c', reason: 'kind_mismatch' },
    ]);
  });

  it('最初の記録と値の意味が違うカテゴリはvalue_type_mismatch', () => {
    const result = assemble([record('a', scores({ ja: 0.1 })), record('b', amounts({ ja: 1 }))], {
      sourceIds: ['a', 'b'],
      combine: 'mean',
    });
    expect(result.excluded).toEqual([{ sourceId: 'b', reason: 'value_type_mismatch' }]);
    expect(result.groups[0]!.content).toEqual({
      kind: 'categorical',
      valueType: 'score',
      categories: [{ label: 'ja', value: 0.1, sourceCount: 1 }],
    });
  });

  it('評価値の合計は422 distribution_not_additive、平均はできる', () => {
    const records = [record('a', scores({ ja: 0.1 })), record('b', scores({ ja: 0.3 }))];
    let caught: unknown;
    try {
      assemble(records, { sourceIds: ['a', 'b'], combine: 'sum' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(DomainError);
    expect(caught).toMatchObject({ status: 422, code: 'distribution_not_additive' });
    const mean = assemble(records, { sourceIds: ['a', 'b'], combine: 'mean' });
    expect(mean.groups[0]!.content).toMatchObject({
      categories: [{ label: 'ja', value: 0.2, sourceCount: 2 }],
    });
  });

  it('合計は全体で1つのグループにし、sourcesは空', () => {
    const result = assemble(
      [record('a', amounts({ ja: 1, en: 2 })), record('b', amounts({ en: 3 }))],
      { sourceIds: ['a', 'b'], combine: 'sum' },
    );
    expect(result.sources).toEqual([]);
    expect(result.groups).toEqual([
      {
        groupKey: DISTRIBUTION_GROUP_ALL,
        label: '',
        sourceIds: ['a', 'b'],
        content: {
          kind: 'categorical',
          valueType: 'amount',
          categories: [
            { label: 'ja', value: 1, sourceCount: 1 },
            { label: 'en', value: 5, sourceCount: 2 },
          ],
        },
      },
    ]);
  });

  it('ヒストグラムはグループの最初の対象と区間が違う対象をedges_mismatchとして外す', () => {
    const result = assemble(
      [
        record('a', histogram([0, 1, 2], [1, 1])),
        record('b', histogram([0, 1, 3], [5, 5])),
        record('c', histogram([0, 2, 4], [2, 2])),
        record('d', histogram([0, 2, 4], [4, 0])),
      ],
      {
        sourceIds: ['a', 'b', 'c', 'd'],
        combine: 'sum',
        groups: [
          { groupKey: 'x', label: 'x', sourceIds: ['a', 'b'] },
          { groupKey: 'y', label: 'y', sourceIds: ['c', 'd'] },
        ],
      },
    );
    expect(result.excluded).toEqual([{ sourceId: 'b', reason: 'edges_mismatch' }]);
    expect(result.groups.map((group) => [group.groupKey, group.sourceIds, group.content])).toEqual([
      ['x', ['a'], { kind: 'histogram', edges: [0, 1, 2], values: [1, 1], sourceCount: 1 }],
      ['y', ['c', 'd'], { kind: 'histogram', edges: [0, 2, 4], values: [6, 2], sourceCount: 2 }],
    ]);
  });

  it('使える記録の無いグループは返さない', () => {
    const result = assemble([record('a', amounts({ ja: 1 }))], {
      sourceIds: ['a', 'b'],
      combine: 'sum',
      groups: [
        { groupKey: 'x', label: 'x', sourceIds: ['a'] },
        { groupKey: 'y', label: 'y', sourceIds: ['b'] },
      ],
    });
    expect(result.groups.map((group) => group.groupKey)).toEqual(['x']);
    expect(result.excluded).toEqual([{ sourceId: 'b', reason: 'missing' }]);
  });

  it('結果に入った記録に最初の記録と違う単位があればunitsDiffer', () => {
    const result = assemble(
      [
        record('a', amounts({ ja: 1 }), { unit: 'hours' }),
        record('b', amounts({ ja: 60 }), { unit: 'minutes' }),
        record('c', histogram([0, 1], [1]), { unit: 'seconds' }),
      ],
      { sourceIds: ['a', 'b', 'c'] },
    );
    expect(result).toMatchObject({ unit: 'hours', unitsDiffer: true });
    // 外した対象の単位は数えない。
    const withoutMinutes = assemble(
      [record('a', amounts({ ja: 1 })), record('c', histogram([0, 1], [1]), { unit: 'seconds' })],
      { sourceIds: ['a', 'c'] },
    );
    expect(withoutMinutes.unitsDiffer).toBe(false);
  });

  it('どの対象にも記録が無ければkindとunitはnull', () => {
    expect(assemble([], { sourceIds: ['a'], combine: 'sum' })).toEqual({
      key: 'language_hours',
      kind: null,
      unit: null,
      unitsDiffer: false,
      sources: [],
      groups: [],
      excluded: [{ sourceId: 'a', reason: 'missing' }],
    });
  });
});
