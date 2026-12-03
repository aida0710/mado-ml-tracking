import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@mado/design-system/http';
import { distributionsApi } from './distributions';

afterEach(() => vi.unstubAllGlobals());

const runId = '00000000-0000-4000-8000-0000000000a1';
const datasetId = '00000000-0000-4000-8000-0000000000b1';
const versionId = '00000000-0000-4000-8000-0000000000b2';
const distributionId = '00000000-0000-4000-8000-0000000000b3';

function stubFetch(body: unknown, status = 200) {
  const fetch = vi.fn().mockResolvedValue(
    new Response(body === undefined ? null : JSON.stringify(body), { status }),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('分布のAPI', () => {
  it('keyの一覧は対象をdistributions/keysへPOSTする', async () => {
    const fetch = stubFetch({ items: [] });
    await distributionsApi.keys('project', { runIds: [runId] });
    expect(fetch.mock.calls[0]![0]).toBe('/api/projects/project/distributions/keys');
    expect(fetch.mock.calls[0]![1]).toMatchObject({ method: 'POST', body: JSON.stringify({ runIds: [runId] }) });
  });

  it('推移は1つのRunのkeyとstepの数をquery stringで渡す', async () => {
    const fetch = stubFetch({ key: 'a b', kind: null, unit: null, points: [], sampled: false, totalSteps: 0 });
    await distributionsApi.history('project', { runId, key: 'a b', maxSteps: 200 });
    expect(fetch.mock.calls[0]![0]).toBe(
      `/api/projects/project/runs/${runId}/distributions/history?key=a+b&maxSteps=200`,
    );
  });

  it('評価値の合計の断りは、APIの文のままの失敗にする', async () => {
    stubFetch({ error: { code: 'distribution_not_additive', message: '評価値は合計できません' } }, 422);
    await expect(
      distributionsApi.query('project', { runIds: [runId], key: 'error_rate', combine: 'sum' }),
    ).rejects.toBeInstanceOf(ApiError);
  });

  it('バージョンの分布の一覧は項目の配列を返し、削除は204を受け取る', async () => {
    const fetch = stubFetch({ items: [] });
    const version = { datasetId, versionId };
    expect(await distributionsApi.datasetVersionDistributions('project', version)).toEqual([]);
    expect(fetch.mock.calls[0]![0]).toBe(
      `/api/projects/project/datasets/${datasetId}/versions/${versionId}/distributions`,
    );
    const deletion = stubFetch(undefined, 204);
    await expect(
      distributionsApi.deleteDatasetVersionDistribution('project', version, distributionId),
    ).resolves.toBeUndefined();
    expect(deletion.mock.calls[0]![0]).toBe(
      `/api/projects/project/datasets/${datasetId}/versions/${versionId}/distributions/${distributionId}`,
    );
    expect(deletion.mock.calls[0]![1]).toMatchObject({ method: 'DELETE' });
  });
});
