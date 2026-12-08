import { createHash, randomUUID } from 'node:crypto';
import type {
  Artifact,
  Dataset,
  DatasetVersion,
  DatasetVersionLocationMatches,
  OpenLineageIngestResult,
  Project,
} from '@mmt/contracts';
import { MAX_LOCATION_LOOKUP_MATCHES } from '@mmt/contracts';
import { datasetVersionLocationMatchesSchema } from '@mmt/contracts/schemas';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { projectFixture, referenceDigest } from './fixtures.js';
import { createHarness, entity, errorCode, request, testDatabaseUrl, type Harness } from './harness.js';

type Fixture = Awaited<ReturnType<typeof projectFixture>>;

describe.skipIf(!testDatabaseUrl)('置き場所からの参照のバージョンの検索（独立PostgreSQL）', () => {
  let harness: Harness;
  // 探す側のProject（project A）と、そこへ共有しているProject・共有していないProject。
  let fixture: Fixture;
  let sharing: Project;
  let unshared: Project;
  beforeAll(async () => {
    harness = await createHarness();
  });
  beforeEach(async () => {
    await harness.reset();
    fixture = await projectFixture(harness);
    sharing = await createProject('Project B');
    unshared = await createProject('Project C');
    await entity(
      await request(harness.app, `/api/projects/${sharing.id}/dataset-shares/${fixture.project.id}`, {
        method: 'PUT',
        cookie: fixture.administrator.cookie,
      }),
      200,
    );
  });
  afterAll(async () => {
    await harness?.close();
  });

  async function createProject(name: string): Promise<Project> {
    return entity<Project>(
      await request(harness.app, '/api/projects', {
        method: 'POST',
        cookie: fixture.administrator.cookie,
        body: { name, visibility: 'private' },
      }),
    );
  }

  async function createDataset(projectId: string, name = 'raw'): Promise<Dataset> {
    return entity<Dataset>(
      await request(harness.app, `/api/projects/${projectId}/datasets`, {
        method: 'POST',
        cookie: fixture.administrator.cookie,
        body: { name, namespace: 'datasets' },
      }),
    );
  }

  async function referenceVersion(dataset: Dataset, version: { version: string; uri: string }) {
    return entity<DatasetVersion>(
      await request(harness.app, `/api/projects/${dataset.projectId}/datasets/${dataset.id}/versions`, {
        method: 'POST',
        cookie: fixture.administrator.cookie,
        body: { ...version, digest: referenceDigest(version.version) },
      }),
    );
  }

  function findByLocation(uri: unknown, cookie = fixture.viewer.cookie) {
    return request(harness.app, `${fixture.basePath}/dataset-versions/by-location`, {
      method: 'POST',
      cookie,
      body: { uri },
    });
  }

  async function matchedVersionIds(uri: string): Promise<string[]> {
    const matches = datasetVersionLocationMatchesSchema.parse(
      await entity<DatasetVersionLocationMatches>(await findByLocation(uri), 200),
    );
    return matches.items.map((match) => match.datasetVersionId);
  }

  it('uriが同じバージョンと、/で終わる置き場所がuriの先頭に一致するバージョンを、近いものから返す', async () => {
    const dataset = await createDataset(fixture.project.id);
    const folder = await referenceVersion(dataset, { version: 'folder', uri: 's3://example-bucket/data/' });
    const subfolder = await referenceVersion(dataset, { version: 'sub', uri: 's3://example-bucket/data/part-1/' });
    const file = await referenceVersion(dataset, { version: 'file', uri: 's3://example-bucket/data/part-1/a.wav' });
    await referenceVersion(dataset, { version: 'other-file', uri: 's3://example-bucket/data/part-1/b.wav' });

    const matches = await entity<DatasetVersionLocationMatches>(
      await findByLocation('s3://example-bucket/data/part-1/a.wav'),
      200,
    );
    expect(matches).toEqual({
      items: [
        {
          projectId: fixture.project.id,
          projectName: 'Test Project',
          datasetId: dataset.id,
          datasetNamespace: 'datasets',
          datasetName: 'raw',
          datasetVersionId: file.id,
          version: 'file',
          uri: 's3://example-bucket/data/part-1/a.wav',
          createdAt: file.createdAt,
        },
        expect.objectContaining({ datasetVersionId: subfolder.id }),
        expect.objectContaining({ datasetVersionId: folder.id }),
      ],
      truncated: false,
    });
    // フォルダそのものを探すと、そのフォルダと上のフォルダが当たる。
    expect(await matchedVersionIds('s3://example-bucket/data/part-1/')).toEqual([subfolder.id, folder.id]);
  });

  it('ただの文字列の比較で、/で終わらない置き場所は先頭の一致では当たらない', async () => {
    const dataset = await createDataset(fixture.project.id);
    const plain = await referenceVersion(dataset, { version: 'plain', uri: 's3://example-bucket/data' });
    const sibling = await referenceVersion(dataset, { version: 'sibling', uri: 's3://example-bucket/data2/' });
    expect(await matchedVersionIds('s3://example-bucket/data2/x.wav')).toEqual([sibling.id]);
    expect(await matchedVersionIds('s3://example-bucket/data/x.wav')).toEqual([]);
    expect(await matchedVersionIds('s3://example-bucket/data')).toEqual([plain.id]);
    expect(await matchedVersionIds('S3://EXAMPLE-BUCKET/data2/x.wav')).toEqual([]);
  });

  it('共有しているProjectのバージョンも返し、共有していないProjectのものは返さない。同じ長さは新しい順', async () => {
    const uri = 's3://example-bucket/copies/';
    const own = await referenceVersion(await createDataset(fixture.project.id), { version: 'own', uri });
    const shared = await referenceVersion(await createDataset(sharing.id), { version: 'shared', uri });
    await referenceVersion(await createDataset(unshared.id), { version: 'unshared', uri });

    const matches = await entity<DatasetVersionLocationMatches>(await findByLocation(`${uri}a.wav`), 200);
    expect(matches.items.map((match) => [match.projectName, match.datasetVersionId])).toEqual([
      ['Project B', shared.id],
      ['Test Project', own.id],
    ]);
  });

  it('Artifactを本体とするバージョンは探さない', async () => {
    const dataset = await createDataset(fixture.project.id);
    const artifact = await entity<Artifact>(
      await request(harness.app, `${fixture.basePath}/artifacts?path=${encodeURIComponent('one.txt')}`, {
        method: 'PUT',
        cookie: fixture.editor.cookie,
        binary: 'one',
        headers: { 'Content-Type': 'text/plain' },
      }),
    );
    const version = await entity<DatasetVersion>(
      await request(harness.app, `${fixture.basePath}/datasets/${dataset.id}/versions`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { version: 'v1', content: { kind: 'artifacts', files: [{ path: 'one.txt', artifactId: artifact.id }] } },
      }),
    );
    expect(await matchedVersionIds(version.uri)).toEqual([]);
  });

  it('ファイルの一覧を持つ参照のバージョンは探さない（日ごとの一覧が同じフォルダに並ぶので、ファイルの名前で探す）', async () => {
    const files = [{ path: 'daily/a.tar', size: 10, sha256: 'a'.repeat(64) }];
    const canonical = files.map((file) => ({ path: file.path, sha256: file.sha256, size: file.size }));
    const listed = await entity<OpenLineageIngestResult>(
      await request(harness.app, `${fixture.basePath}/openlineage/api/v1/lineage`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: {
          eventType: 'COMPLETE',
          eventTime: '2026-11-06T15:00:00.000Z',
          producer: 'https://example.com/acquisition',
          schemaURL: 'https://openlineage.io/spec/2-0-2/OpenLineage.json#/$defs/RunEvent',
          run: { runId: randomUUID(), facets: {} },
          job: { namespace: 'acquisition', name: 'acquisition.daily' },
          outputs: [
            {
              namespace: 'acquisition',
              name: 'daily',
              facets: {
                version: { datasetVersion: '2026-11-06' },
                mmt_datasetVersion: {
                  uri: 's3://example-bucket/daily/',
                  digest: `sha256:${createHash('sha256').update(JSON.stringify(canonical)).digest('hex')}`,
                  files,
                },
              },
            },
          ],
        },
      }),
    );
    expect(listed.outputDatasetVersionIds).toHaveLength(1);
    const location = await referenceVersion(await createDataset(fixture.project.id), {
      version: 'location',
      uri: 's3://example-bucket/daily/',
    });
    expect(await matchedVersionIds('s3://example-bucket/daily/a.tar')).toEqual([location.id]);
  });

  it(`${MAX_LOCATION_LOOKUP_MATCHES}件を超えたら切って、truncatedにする`, async () => {
    const dataset = await createDataset(fixture.project.id);
    for (let index = 0; index <= MAX_LOCATION_LOOKUP_MATCHES; index += 1)
      await referenceVersion(dataset, { version: `v${index}`, uri: 's3://example-bucket/many/' });
    const matches = await entity<DatasetVersionLocationMatches>(
      await findByLocation('s3://example-bucket/many/a.wav'),
      200,
    );
    expect(matches.items).toHaveLength(MAX_LOCATION_LOOKUP_MATCHES);
    expect(matches.truncated).toBe(true);
  });

  it('Projectを読めない人は403。空のuriと長すぎるuriは422', async () => {
    expect((await findByLocation('s3://example-bucket/data/', fixture.outsider.cookie)).status).toBe(403);
    for (const uri of ['', 'x'.repeat(4001)]) {
      const response = await findByLocation(uri);
      expect(response.status).toBe(422);
      expect(await errorCode(response)).toBe('invalid_request');
    }
  });
});
