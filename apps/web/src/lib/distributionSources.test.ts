import { describe, expect, it } from 'vitest';
import { DISTRIBUTION_GROUP_ALL, type DistributionQueryResult } from '@mmt/contracts';
import { distributionQuerySources } from './distributionSources';

const content = { kind: 'categorical' as const, valueType: 'amount' as const, categories: [] };
const result = (changes: Partial<DistributionQueryResult>): DistributionQueryResult => ({
  key: 'language_hours',
  kind: 'categorical',
  unit: null,
  unitsDiffer: false,
  sources: [],
  groups: [],
  excluded: [],
  ...changes,
});
const labels = {
  sourceLabel: (id: string) => `name of ${id}`,
  allGroupLabel: 'all (sum)',
  groupLabel: (label: string) => `${label} (sum)`,
};

describe('distributionQuerySources', () => {
  it('対象ごとの結果は要求の順に、対象の名前で並べる', () => {
    const sources = distributionQuerySources(
      result({ sources: [{ sourceId: 'r1', step: 1, timestamp: '2026-01-01T00:00:00.000Z', content }] }),
      labels,
    );
    expect(sources).toEqual([{ id: 'r1', label: 'name of r1', combined: false, content }]);
  });

  it('まとめた結果はグループごとに、まとめ方を添えた名前で並べ、全体の1グループは全体の名前にする', () => {
    const sources = distributionQuerySources(
      result({
        groups: [
          { groupKey: DISTRIBUTION_GROUP_ALL, label: DISTRIBUTION_GROUP_ALL, sourceIds: ['r1'], content },
          { groupKey: 'a', label: 'dataset=a', sourceIds: ['r2'], content },
        ],
      }),
      labels,
    );
    expect(sources.map((source) => [source.label, source.combined])).toEqual([
      ['all (sum)', true],
      ['dataset=a (sum)', true],
    ]);
    expect(sources[1]!.id).not.toBe(sources[0]!.id);
  });
});
