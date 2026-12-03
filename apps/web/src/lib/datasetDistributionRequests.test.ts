import { describe, expect, it } from 'vitest';
import type { Distribution, DistributionContent } from '@mmt/contracts';
import {
  DATASET_COMPARE_MAX_VERSIONS,
  planDatasetComparison,
  planLatestRunDistributions,
} from './datasetDistributionRequests';

const distribution = (key: string, content: DistributionContent): Distribution => ({
  ...content,
  id: `${key}-id`,
  projectId: 'project',
  key,
  unit: null,
  source: { kind: 'dataset_version', datasetVersionId: 'v1' },
  timestamp: '2026-01-01T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
});
const hours = distribution('language_hours', {
  kind: 'categorical',
  valueType: 'amount',
  categories: [{ label: 'ja', value: 1 }],
});
const errorRate = distribution('error_rate', {
  kind: 'categorical',
  valueType: 'score',
  categories: [{ label: 'ja', value: 0.1 }],
});

describe('planDatasetComparison', () => {
  it('比べないときは頼まず、一覧の記録をそのまま描く', () => {
    expect(planDatasetComparison({ distributions: [hours], versionId: 'v1', compareVersionIds: [], isSummed: true })).toEqual([]);
  });

  it('keyごとに選んだバージョンを先頭にして頼み、評価値は合計しない', () => {
    const plans = planDatasetComparison({
      distributions: [hours, errorRate],
      versionId: 'v1',
      compareVersionIds: ['v2', 'v3'],
      isSummed: true,
    });
    expect(plans.map((plan) => [plan.id, plan.kind === 'query' && plan.request])).toEqual([
      ['language_hours', { datasetVersionIds: ['v1', 'v2', 'v3'], key: 'language_hours', combine: 'sum' }],
      ['error_rate', { datasetVersionIds: ['v1', 'v2', 'v3'], key: 'error_rate', combine: 'none' }],
    ]);
  });

  it('比べるバージョンは図に描ける数まで', () => {
    const compareVersionIds = Array.from({ length: DATASET_COMPARE_MAX_VERSIONS + 2 }, (_, index) => `c${index}`);
    const [plan] = planDatasetComparison({ distributions: [hours], versionId: 'v1', compareVersionIds, isSummed: false });
    expect(plan?.kind === 'query' && plan.request.datasetVersionIds).toHaveLength(DATASET_COMPARE_MAX_VERSIONS + 1);
  });
});

describe('planLatestRunDistributions', () => {
  it('作成元のRunのkeyごとに最新の分布を頼む', () => {
    expect(planLatestRunDistributions('run', ['a'])).toEqual([
      { id: 'a', kind: 'query', request: { runIds: ['run'], key: 'a', combine: 'none' } },
    ]);
  });
});
