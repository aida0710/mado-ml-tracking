import { createHash, randomUUID } from 'node:crypto';
import type {
  Dataset,
  DatasetFileNameMatches,
  DatasetVersion,
  DatasetVersionParentPage,
  LineageGraph,
  OpenLineageIngestResult,
  Project,
  ProjectDatasetShares,
} from '@mmt/contracts';
import {
  datasetFileNameMatchesSchema,
  lineageGraphSchema,
  projectDatasetSharesSchema,
} from '@mmt/contracts/schemas';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { projectFixture, referenceDigest } from './fixtures.js';
import { createHarness, entity, request, testDatabaseUrl, type Harness } from './harness.js';

const PRODUCER = 'https://example.com/audio-ingest';
const SCHEMA_URL = 'https://openlineage.io/spec/2-0-2/OpenLineage.json#/$defs/RunEvent';
const SHARDS = [
  { path: 'podcasts/2026-11-06/shard-a.tar', size: 10, sha256: 'a'.repeat(64) },
  { path: 'podcasts/2026-11-06/shard-b.tar', size: 20, sha256: 'b'.repeat(64) },
];

function manifestDigest(files: typeof SHARDS): string {
  const canonical = files.map((file) => ({ path: file.path, sha256: file.sha256, size: file.size }));
  return `sha256:${createHash('sha256').update(JSON.stringify(canonical)).digest('hex')}`;
}

describe.skipIf(!testDatabaseUrl)('Projectの間のデータセットの共有（独立PostgreSQL）', () => {
  let harness: Harness;
  // 取得のProject（共有元）と、前処理のProject（共有先）。
  let ingest: Awaited<ReturnType<typeof projectFixture>>;
  let processing: Project;
  let processingToken: string;
  let ingested: DatasetVersion;
  let campaignInput: DatasetVersion;

  beforeAll(async () => {
    harness = await createHarness();
  });
  afterAll(async () => {
    await harness?.close();
  });

  const processingPath = () => `/api/projects/${processing.id}`;

  async function createProject(name: string): Promise<Project> {
    const project = await entity<Project>(
      await request(harness.app, '/api/projects', {
        method: 'POST',
        cookie: ingest.administrator.cookie,
        body: { name, visibility: 'private' },
      }),
    );
    await entity(
      await request(harness.app, `/api/projects/${project.id}/members/${ingest.editor.userId}`, {
        method: 'PUT',
        cookie: ingest.administrator.cookie,
        body: { role: 'editor' },
      }),
      200,
    );
    return project;
  }

  async function referenceVersion(projectId: string, name: string): Promise<DatasetVersion> {
    const dataset = await entity<Dataset>(
      await request(harness.app, `/api/projects/${projectId}/datasets`, {
        method: 'POST',
        cookie: ingest.editor.cookie,
        body: { name },
      }),
    );
    return entity<DatasetVersion>(
      await request(harness.app, `/api/projects/${projectId}/datasets/${dataset.id}/versions`, {
        method: 'POST',
        cookie: ingest.editor.cookie,
        body: { version: 'campaign-1', uri: `s3://processing/${name}/`, digest: referenceDigest(name) },
      }),
    );
  }

  /** 取得の処理がOpenLineageで送ったバージョン（ファイルの一覧つき）。 */
  async function ingestVersion(): Promise<DatasetVersion> {
    const result = await entity<OpenLineageIngestResult>(
      await request(harness.app, `${ingest.basePath}/openlineage/api/v1/lineage`, {
        method: 'POST',
        cookie: ingest.editor.cookie,
        body: {
          eventType: 'COMPLETE',
          eventTime: '2026-11-06T15:00:00.000Z',
          producer: PRODUCER,
          schemaURL: SCHEMA_URL,
          run: { runId: randomUUID(), facets: {} },
          job: { namespace: 'audio-ingest', name: 'ingest.podcasts' },
          outputs: [
            {
              namespace: 'audio-ingest',
              name: 'podcasts',
              facets: {
                version: { datasetVersion: '2026-11-06' },
                mmt_datasetVersion: {
                  uri: 's3://raw/_manifests/podcasts/2026-11-06.json',
                  digest: manifestDigest(SHARDS),
                  files: SHARDS,
                },
              },
            },
          ],
        },
      }),
    );
    const datasets = await entity<{ items: Dataset[] }>(
      await request(harness.app, `${ingest.basePath}/datasets`, { cookie: ingest.editor.cookie }),
      200,
    );
    const versions = await entity<{ items: DatasetVersion[] }>(
      await request(harness.app, `${ingest.basePath}/datasets/${datasets.items[0]!.id}/versions`, {
        cookie: ingest.editor.cookie,
      }),
      200,
    );
    return versions.items.find((version) => version.id === result.outputDatasetVersionIds[0])!;
  }

  function share(from: string, to: string, cookie = ingest.administrator.cookie) {
    return request(harness.app, `/api/projects/${from}/dataset-shares/${to}`, { method: 'PUT', cookie });
  }

  function findByName(fileNames: string[]) {
    return request(harness.app, `${processingPath()}/dataset-versions/files-by-name`, {
      method: 'POST',
      token: processingToken,
      body: { fileNames },
    });
  }

  function appendParent(child: DatasetVersion, parentIds: string[]) {
    return request(
      harness.app,
      `/api/projects/${child.projectId}/datasets/${child.datasetId}/versions/${child.id}/parents`,
      {
        method: 'POST',
        token: processingToken,
        body: { parentDatasetVersionIds: parentIds, reason: '入力のtarの名前が一致', evidence: { matched: 2 } },
      },
    );
  }

  beforeEach(async () => {
    await harness.reset();
    ingest = await projectFixture(harness);
    processing = await createProject('Processing');
    // 前処理の側で動くtokenは、前処理のProjectに縛られている。
    processingToken = (
      await entity<{ token: string }>(
        await request(harness.app, '/api/tokens', {
          method: 'POST',
          cookie: ingest.editor.cookie,
          body: { name: 'processing', projectId: processing.id, scopes: ['read', 'registry:write'] },
        }),
      )
    ).token;
    ingested = await ingestVersion();
    campaignInput = await referenceVersion(processing.id, 'campaign-input');
  });

  it('共有すると、共有先のtokenが共有元のファイルを名前で探し、そのバージョンを親にでき、Lineageに出る', async () => {
    const before = await entity<DatasetFileNameMatches>(await findByName(['shard-a.tar']), 200);
    expect(before).toEqual({ items: [], truncated: false });
    expect((await appendParent(campaignInput, [ingested.id])).status).toBe(404);

    // 共有を決めるのは共有元の管理者だけ。
    expect((await share(ingest.project.id, processing.id, ingest.editor.cookie)).status).toBe(403);
    const shares = await entity<ProjectDatasetShares>(await share(ingest.project.id, processing.id), 200);
    expect(projectDatasetSharesSchema.parse(shares).sharedWith).toMatchObject([
      { projectId: ingest.project.id, sharedWithProjectId: processing.id, sharedWithProjectName: 'Processing' },
    ]);
    const seenFromProcessing = await entity<ProjectDatasetShares>(
      await request(harness.app, `${processingPath()}/dataset-shares`, { token: processingToken }),
      200,
    );
    expect(seenFromProcessing.sharedFrom).toMatchObject([{ projectName: 'Test Project' }]);

    const found = datasetFileNameMatchesSchema.parse(
      await entity(await findByName(['shard-a.tar', 'shard-b.tar', 'missing.tar']), 200),
    );
    expect(found.items).toEqual([
      expect.objectContaining({
        fileName: 'shard-a.tar',
        path: 'podcasts/2026-11-06/shard-a.tar',
        projectId: ingest.project.id,
        datasetNamespace: 'audio-ingest',
        datasetName: 'podcasts',
        datasetVersionId: ingested.id,
        version: '2026-11-06',
      }),
      expect.objectContaining({ fileName: 'shard-b.tar', datasetVersionId: ingested.id }),
    ]);

    const parents = await entity<DatasetVersionParentPage>(await appendParent(campaignInput, [ingested.id]), 200);
    // 共有元のProjectを読めないtokenにも、親の呼び名が返る。
    expect(parents.items).toMatchObject([
      {
        parentDatasetVersionId: ingested.id,
        parentProjectId: ingest.project.id,
        projectId: processing.id,
        parentProjectName: 'Test Project',
        parentDatasetNamespace: 'audio-ingest',
        parentDatasetName: 'podcasts',
        parentVersion: '2026-11-06',
      },
    ]);
    const graph = lineageGraphSchema.parse(
      await entity<LineageGraph>(
        await request(harness.app, `${processingPath()}/lineage`, { token: processingToken }),
        200,
      ),
    );
    expect(graph.nodes).toContainEqual({
      id: ingested.id,
      kind: 'datasetVersion',
      label: 'podcasts 2026-11-06',
      projectId: ingest.project.id,
      projectName: 'Test Project',
    });
    expect(graph.edges).toContainEqual({
      source: ingested.id,
      target: campaignInput.id,
      relation: 'parentDataset',
    });

    // 共有先が親にしたバージョンは、共有元で消せない。
    const deletion = await request(
      harness.app,
      `${ingest.basePath}/datasets/${ingested.datasetId}/versions/${ingested.id}`,
      { method: 'DELETE', cookie: ingest.administrator.cookie },
    );
    expect(deletion.status).toBe(409);
  });

  it('データが流れている向きと逆の共有は、共有をやめたあとも循環になるので422', async () => {
    expect((await share(ingest.project.id, ingest.project.id)).status).toBe(422);
    await entity(await share(ingest.project.id, processing.id), 200);
    const reverse = await share(processing.id, ingest.project.id);
    expect(reverse.status).toBe(422);
    expect(await reverse.json()).toMatchObject({ code: 'dataset_share_cycle' });

    await entity(await appendParent(campaignInput, [ingested.id]), 200);
    const unshared = await request(
      harness.app,
      `${ingest.basePath}/dataset-shares/${processing.id}`,
      { method: 'DELETE', cookie: ingest.administrator.cookie },
    );
    expect(unshared.status).toBe(204);
    // 親にした記録が残るので、逆向きの共有はまだ循環になる。名前での検索は共有元を探さなくなる。
    expect((await share(processing.id, ingest.project.id)).status).toBe(422);
    expect(await entity<DatasetFileNameMatches>(await findByName(['shard-a.tar']), 200)).toEqual({
      items: [],
      truncated: false,
    });
  });

  it('共有元のProjectを完全に削除すると、共有先が親にした記録と共有も消える', async () => {
    await entity(await share(ingest.project.id, processing.id), 200);
    await entity(await appendParent(campaignInput, [ingested.id]), 200);
    expect(
      (
        await request(harness.app, `${ingest.basePath}/archive`, {
          method: 'POST',
          cookie: ingest.administrator.cookie,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await request(harness.app, `/api/admin/projects/${ingest.project.id}`, {
          method: 'DELETE',
          cookie: ingest.administrator.cookie,
        })
      ).status,
    ).toBe(204);

    const remaining = await harness.database.query(
      'SELECT count(*)::int AS count FROM dataset_version_parent_additions WHERE project_id=$1',
      [processing.id],
    );
    expect(remaining.rows).toEqual([{ count: 0 }]);
    const graph = await entity<LineageGraph>(
      await request(harness.app, `${processingPath()}/lineage`, { token: processingToken }),
      200,
    );
    expect(graph.nodes.map((node) => node.id)).not.toContain(ingested.id);
    const shares = await entity<ProjectDatasetShares>(
      await request(harness.app, `${processingPath()}/dataset-shares`, { token: processingToken }),
      200,
    );
    expect(shares).toEqual({ sharedWith: [], sharedFrom: [] });
  });
});
