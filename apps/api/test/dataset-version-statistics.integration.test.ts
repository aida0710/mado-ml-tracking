import { createHash, randomUUID } from 'node:crypto';
import type { Artifact, Dataset, DatasetVersion, OpenLineageIngestResult } from '@mmt/contracts';
import { datasetVersionSchema } from '@mmt/contracts/schemas';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { projectFixture, referenceDigest } from './fixtures.js';
import { createHarness, entity, errorCode, request, testDatabaseUrl, type Harness } from './harness.js';

type Fixture = Awaited<ReturnType<typeof projectFixture>>;

const PRODUCER = 'https://example.com/audio-copy';
const SCHEMA_URL = 'https://openlineage.io/spec/2-0-2/OpenLineage.json#/$defs/RunEvent';
const COPIES_URI = 's3://example-bucket/copies/';
const LISTED_FILES = [
  { path: 'copies/a.wav', size: 10, sha256: 'a'.repeat(64) },
  { path: 'copies/b.wav', size: 20, sha256: 'b'.repeat(64) },
];

/** 参照のバージョンのファイルの一覧から、サーバーと同じ形で計算したdigest。 */
function listDigest(files: typeof LISTED_FILES): string {
  const canonical = files.map((file) => ({ path: file.path, sha256: file.sha256, size: file.size }));
  return `sha256:${createHash('sha256').update(JSON.stringify(canonical)).digest('hex')}`;
}

describe.skipIf(!testDatabaseUrl)('DatasetVersionに記録した数（独立PostgreSQL）', () => {
  let harness: Harness;
  let fixture: Fixture;
  let dataset: Dataset;
  beforeAll(async () => {
    harness = await createHarness();
  });
  beforeEach(async () => {
    await harness.reset();
    fixture = await projectFixture(harness);
    dataset = await entity<Dataset>(
      await request(harness.app, `${fixture.basePath}/datasets`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { name: 'copies', namespace: 'audio' },
      }),
    );
  });
  afterAll(async () => {
    await harness?.close();
  });

  const versionsPath = () => `${fixture.basePath}/datasets/${dataset.id}/versions`;

  function createVersion(body: Record<string, unknown>) {
    return request(harness.app, versionsPath(), { method: 'POST', cookie: fixture.editor.cookie, body });
  }

  async function referenceVersion(statistics: Record<string, unknown> = {}): Promise<DatasetVersion> {
    return entity<DatasetVersion>(
      await createVersion({ version: 'copies-1', uri: COPIES_URI, digest: referenceDigest('copies'), ...statistics }),
    );
  }

  async function artifactsVersion(statistics: Record<string, unknown> = {}) {
    const artifact = await entity<Artifact>(
      await request(harness.app, `${fixture.basePath}/artifacts?path=${encodeURIComponent('one.txt')}`, {
        method: 'PUT',
        cookie: fixture.editor.cookie,
        binary: 'one',
        headers: { 'Content-Type': 'text/plain' },
      }),
    );
    return createVersion({
      version: 'artifacts-1',
      content: { kind: 'artifacts', files: [{ path: 'one.txt', artifactId: artifact.id }] },
      ...statistics,
    });
  }

  function setStatistics(
    version: DatasetVersion,
    body: unknown,
    caller: { cookie?: string; token?: string } = { cookie: fixture.editor.cookie },
  ) {
    return request(harness.app, `${fixture.basePath}/datasets/${version.datasetId}/versions/${version.id}/statistics`, {
      method: 'PATCH',
      ...caller,
      body,
    });
  }

  function sendLineage(output: { runId: string; facet: Record<string, unknown>; token?: string }) {
    return request(harness.app, `${fixture.basePath}/openlineage/api/v1/lineage`, {
      method: 'POST',
      ...(output.token ? { token: output.token } : { cookie: fixture.editor.cookie }),
      body: {
        eventType: 'COMPLETE',
        eventTime: '2026-11-06T15:00:00.000Z',
        producer: PRODUCER,
        schemaURL: SCHEMA_URL,
        run: { runId: output.runId, facets: {} },
        job: { namespace: 'audio-copy', name: 'copy.recordings' },
        outputs: [
          {
            namespace: 'audio-copy',
            name: 'recordings',
            facets: {
              version: { datasetVersion: 'copies-1' },
              mmt_datasetVersion: { uri: COPIES_URI, digest: referenceDigest('copies'), ...output.facet },
            },
          },
        ],
      },
    });
  }

  /** OpenLineageが作ったバージョンを、viewerがAPIで読んだ形。 */
  async function readVersion(versionId: string): Promise<DatasetVersion> {
    const row = await harness.database.query<{ dataset_id: string }>(
      'SELECT dataset_id FROM dataset_versions WHERE id=$1',
      [versionId],
    );
    const versions = await entity<{ items: DatasetVersion[] }>(
      await request(harness.app, `${fixture.basePath}/datasets/${row.rows[0]!.dataset_id}/versions`, {
        cookie: fixture.viewer.cookie,
      }),
      200,
    );
    return versions.items.find((version) => version.id === versionId)!;
  }

  const lineageVersion = (result: OpenLineageIngestResult) => readVersion(result.outputDatasetVersionIds[0]!);

  async function statisticsAuditDetails(versionId: string) {
    const events = await harness.database.query<{ outcome: string; details: Record<string, unknown> }>(
      `SELECT outcome,details FROM audit_events WHERE action='dataset.version.statistics.set' AND resource_id=$1
        ORDER BY occurred_at`,
      [versionId],
    );
    return events.rows;
  }

  describe('作成', () => {
    it('一覧を持たない参照のバージョンは、送った数をそのまま記録し、分からない数はnullのまま', async () => {
      const version = await referenceVersion({ fileCount: 1200, durationSeconds: 3600.5 });
      expect(datasetVersionSchema.parse(version)).toMatchObject({
        contentKind: 'reference',
        fileCount: 1200,
        totalSize: null,
        durationSeconds: 3600.5,
      });
      const listed = await entity<{ items: DatasetVersion[] }>(
        await request(harness.app, versionsPath(), { cookie: fixture.viewer.cookie }),
        200,
      );
      expect(listed.items).toEqual([version]);
    });

    it('数を送らない参照のバージョンは、3つともnull', async () => {
      expect(await referenceVersion()).toMatchObject({ fileCount: null, totalSize: null, durationSeconds: null });
    });

    it('負の数・整数でないファイル数・未知の値は422', async () => {
      for (const statistics of [{ fileCount: -1 }, { fileCount: 1.5 }, { totalSize: -10 }, { durationSeconds: -1 }]) {
        const response = await createVersion({
          version: 'bad',
          uri: COPIES_URI,
          digest: referenceDigest('bad'),
          ...statistics,
        });
        expect(response.status).toBe(422);
        expect(await errorCode(response)).toBe('invalid_request');
      }
    });

    it('Artifactのバージョンの数は一覧から決まり、違う数は422 dataset_counts_mismatch。長さは記録する', async () => {
      const mismatch = await artifactsVersion({ fileCount: 2 });
      expect(mismatch.status).toBe(422);
      expect(await mismatch.json()).toMatchObject({
        code: 'dataset_counts_mismatch',
        field: 'fileCount',
        expected: 1,
      });
      const version = await entity<DatasetVersion>(
        await artifactsVersion({ fileCount: 1, totalSize: 3, durationSeconds: 12.25 }),
      );
      expect(version).toMatchObject({ contentKind: 'artifacts', fileCount: 1, totalSize: 3, durationSeconds: 12.25 });
    });
  });

  describe('PATCH .../statistics', () => {
    it('editorが直すと、直したバージョンを返し、前と後の値を監査に残す', async () => {
      const version = await referenceVersion({ fileCount: 10 });
      const updated = await entity<DatasetVersion>(
        await setStatistics(version, { fileCount: 12, totalSize: 4096, durationSeconds: 90 }),
        200,
      );
      expect(datasetVersionSchema.parse(updated)).toEqual({
        ...version,
        fileCount: 12,
        totalSize: 4096,
        durationSeconds: 90,
      });
      expect(await statisticsAuditDetails(version.id)).toEqual([
        {
          outcome: 'success',
          details: {
            datasetId: dataset.id,
            fileCount: 12,
            totalSize: 4096,
            durationSeconds: 90,
            previousFileCount: 10,
            previousTotalSize: null,
            previousDurationSeconds: null,
          },
        },
      ]);
    });

    it('省いた項目は変えず、nullは消す', async () => {
      const version = await referenceVersion({ fileCount: 10, totalSize: 100, durationSeconds: 60 });
      const cleared = await entity<DatasetVersion>(await setStatistics(version, { totalSize: null }), 200);
      expect(cleared).toMatchObject({ fileCount: 10, totalSize: null, durationSeconds: 60 });
    });

    it('何も変わらない要求は、何も書かずに今のバージョンを返す', async () => {
      const version = await referenceVersion({ fileCount: 10, durationSeconds: 60 });
      const unchanged = await entity<DatasetVersion>(
        await setStatistics(version, { fileCount: 10, durationSeconds: 60 }),
        200,
      );
      expect(unchanged).toEqual(version);
      expect(await statisticsAuditDetails(version.id)).toEqual([]);
    });

    it('空の本文と知らない項目は422', async () => {
      const version = await referenceVersion();
      for (const body of [{}, { fileCount: 1, uri: 's3://example-bucket/other/' }, { durationSeconds: -0.5 }]) {
        const response = await setStatistics(version, body);
        expect(response.status).toBe(422);
        expect(await errorCode(response)).toBe('invalid_request');
      }
    });

    it('viewerは403で、断ったことを監査に残す。registry:writeの無いtokenも403。無いバージョンは404', async () => {
      const version = await referenceVersion();
      expect((await setStatistics(version, { fileCount: 1 }, { cookie: fixture.viewer.cookie })).status).toBe(403);
      expect(await statisticsAuditDetails(version.id)).toMatchObject([
        { outcome: 'denied', details: { datasetId: dataset.id, fileCount: 1 } },
      ]);
      const readOnlyToken = (
        await entity<{ token: string }>(
          await request(harness.app, '/api/tokens', {
            method: 'POST',
            cookie: fixture.editor.cookie,
            body: { name: 'read-only', projectId: fixture.project.id, scopes: ['read'] },
          }),
        )
      ).token;
      const scoped = await setStatistics(version, { fileCount: 1 }, { token: readOnlyToken });
      expect(scoped.status).toBe(403);
      expect(await errorCode(scoped)).toBe('scope_required');
      const missing = await setStatistics({ ...version, id: randomUUID() }, { fileCount: 1 });
      expect(missing.status).toBe(404);
    });

    it('Artifactのバージョンの数を変えると409 dataset_version_counts_fixed。同じ数と長さは通る', async () => {
      const version = await entity<DatasetVersion>(await artifactsVersion());
      const refused = await setStatistics(version, { fileCount: 5 });
      expect(refused.status).toBe(409);
      expect(await refused.json()).toMatchObject({
        code: 'dataset_version_counts_fixed',
        fields: ['fileCount'],
      });
      expect(await statisticsAuditDetails(version.id)).toMatchObject([{ outcome: 'denied' }]);
      const updated = await entity<DatasetVersion>(
        await setStatistics(version, { fileCount: 1, totalSize: 3, durationSeconds: 7.5 }),
        200,
      );
      expect(updated).toMatchObject({ fileCount: 1, totalSize: 3, durationSeconds: 7.5 });
      expect((await setStatistics(version, { totalSize: null })).status).toBe(409);
    });

    it('一覧つきの参照のバージョンの数も変えられない', async () => {
      const version = await lineageVersion(
        await entity<OpenLineageIngestResult>(
          await sendLineage({
            runId: randomUUID(),
            facet: { digest: listDigest(LISTED_FILES), files: LISTED_FILES },
          }),
        ),
      );
      expect(version).toMatchObject({ contentKind: 'reference', fileCount: 2, totalSize: 30 });
      const refused = await setStatistics(version, { totalSize: 31 });
      expect(refused.status).toBe(409);
      expect(await errorCode(refused)).toBe('dataset_version_counts_fixed');
      expect(await entity<DatasetVersion>(await setStatistics(version, { durationSeconds: 1 }), 200)).toMatchObject({
        fileCount: 2,
        totalSize: 30,
        durationSeconds: 1,
      });
    });
  });

  describe('OpenLineageのmmt_datasetVersion', () => {
    it('新しいバージョンに数を記録し、同じRunの送り直しで一覧の無いバージョンの数を直す', async () => {
      const runId = randomUUID();
      const created = await lineageVersion(
        await entity<OpenLineageIngestResult>(
          await sendLineage({ runId, facet: { fileCount: 100, totalSize: 1000, durationSeconds: 600 } }),
        ),
      );
      expect(created).toMatchObject({ fileCount: 100, totalSize: 1000, durationSeconds: 600 });

      // Runは最初のCOMPLETEで終わっている。数だけの送り直しは通る。省いた項目は変えない。
      const resent = await entity<OpenLineageIngestResult>(
        await sendLineage({ runId, facet: { fileCount: 150, durationSeconds: 900 } }),
        200,
      );
      expect(resent.outputDatasetVersionIds).toEqual([created.id]);
      expect(await lineageVersion(resent)).toEqual({
        ...created,
        fileCount: 150,
        totalSize: 1000,
        durationSeconds: 900,
      });
      expect(await statisticsAuditDetails(created.id)).toMatchObject([
        { outcome: 'success', details: { fileCount: 150, previousFileCount: 100, durationSeconds: 900 } },
      ]);

      // 同じ数の送り直しと、数の無い送り直しは何も書かない。
      await entity(await sendLineage({ runId, facet: { fileCount: 150 } }), 200);
      await entity(await sendLineage({ runId, facet: {} }), 200);
      expect(await statisticsAuditDetails(created.id)).toHaveLength(1);
    });

    it('送り直しで数を直すにも、registry:writeが要る', async () => {
      const runId = randomUUID();
      const created = await lineageVersion(
        await entity<OpenLineageIngestResult>(await sendLineage({ runId, facet: { fileCount: 100 } })),
      );
      const runsOnlyToken = (
        await entity<{ token: string }>(
          await request(harness.app, '/api/tokens', {
            method: 'POST',
            cookie: fixture.editor.cookie,
            body: { name: 'runs-only', projectId: fixture.project.id, scopes: ['read', 'runs:write'] },
          }),
        )
      ).token;
      const refused = await sendLineage({ runId, facet: { fileCount: 150 }, token: runsOnlyToken });
      expect(refused.status).toBe(403);
      expect(await errorCode(refused)).toBe('scope_required');
      expect(await readVersion(created.id)).toMatchObject({ fileCount: 100 });
    });

    it('一覧つきのバージョンは、一覧と違う数を断り、送り直しの数では何も変えない', async () => {
      const facet = { digest: listDigest(LISTED_FILES), files: LISTED_FILES };
      const mismatch = await sendLineage({ runId: randomUUID(), facet: { ...facet, totalSize: 31 } });
      expect(mismatch.status).toBe(422);
      expect(await errorCode(mismatch)).toBe('dataset_counts_mismatch');

      const runId = randomUUID();
      const created = await lineageVersion(
        await entity<OpenLineageIngestResult>(await sendLineage({ runId, facet: { ...facet, durationSeconds: 5 } })),
      );
      expect(created).toMatchObject({ fileCount: 2, totalSize: 30, durationSeconds: 5 });
      const resent = await entity<OpenLineageIngestResult>(
        await sendLineage({ runId, facet: { ...facet, fileCount: 3, durationSeconds: 8 } }),
        200,
      );
      expect(await lineageVersion(resent)).toEqual(created);
      expect(await statisticsAuditDetails(created.id)).toEqual([]);
    });
  });

  describe('DBの決まり（migration 083）', () => {
    it('一覧の無い参照のバージョンは、記録した数とストレージ接続の列だけを変えられる', async () => {
      const version = await referenceVersion();
      await harness.database.query(
        'UPDATE dataset_versions SET file_count=1,total_size=2,duration_seconds=3.5 WHERE id=$1',
        [version.id],
      );
      await expect(
        harness.database.query(
          'UPDATE dataset_versions SET file_count=1,total_size=2,duration_seconds=3.5 WHERE id=$1',
          [version.id],
        ),
      ).rejects.toThrow('Registry versions are immutable');
      await expect(
        harness.database.query(
          `UPDATE dataset_versions SET uri='s3://example-bucket/other/',duration_seconds=4 WHERE id=$1`,
          [version.id],
        ),
      ).rejects.toThrow('Registry versions are immutable');
    });

    it('一覧を持つバージョンのファイル数と合計バイト数は変えられず、長さは変えられる', async () => {
      const version = await entity<DatasetVersion>(await artifactsVersion());
      await expect(
        harness.database.query('UPDATE dataset_versions SET total_size=0 WHERE id=$1', [version.id]),
      ).rejects.toThrow('Registry versions are immutable');
      await harness.database.query('UPDATE dataset_versions SET duration_seconds=1 WHERE id=$1', [version.id]);
    });

    it('一覧つきの参照のバージョンのファイル数と合計バイト数も、DBで変えられない', async () => {
      const version = await lineageVersion(
        await entity<OpenLineageIngestResult>(
          await sendLineage({
            runId: randomUUID(),
            facet: { digest: listDigest(LISTED_FILES), files: LISTED_FILES },
          }),
        ),
      );
      await expect(
        harness.database.query('UPDATE dataset_versions SET total_size=31 WHERE id=$1', [version.id]),
      ).rejects.toThrow('Registry versions are immutable');
    });

    it('長さは0以上の有限の数だけ', async () => {
      const version = await referenceVersion();
      for (const duration of ['-1', 'NaN', 'Infinity']) {
        await expect(
          harness.database.query(`UPDATE dataset_versions SET duration_seconds=$2::double precision WHERE id=$1`, [
            version.id,
            duration,
          ]),
        ).rejects.toThrow(/duration_seconds_check/);
      }
    });
  });
});
