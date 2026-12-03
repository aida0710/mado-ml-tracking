import { createHash, randomUUID } from 'node:crypto';
import type {
  Dataset,
  DatasetReferenceFilePage,
  DatasetVersion,
  LineageGraph,
  OpenLineageIngestResult,
  Run,
} from '@mmt/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { projectFixture } from './fixtures.js';
import { createHarness, entity, request, testDatabaseUrl, type Harness } from './harness.js';

const PRODUCER = 'https://example.com/audio-ingest';
const SCHEMA_URL = 'https://openlineage.io/spec/2-0-2/OpenLineage.json#/$defs/RunEvent';
const STARTED_AT = '2026-11-05T15:00:00.000Z';
const ENDED_AT = '2026-11-06T15:00:00.000Z';
const DIGEST = 'a'.repeat(64);

describe.skipIf(!testDatabaseUrl)('OpenLineageの受け口（独立PostgreSQL）', () => {
  let harness: Harness;
  let fixture: Awaited<ReturnType<typeof projectFixture>>;
  beforeAll(async () => {
    harness = await createHarness();
  });
  beforeEach(async () => {
    await harness.reset();
    fixture = await projectFixture(harness);
  });
  afterAll(async () => {
    await harness?.close();
  });

  type Caller = { cookie?: string; token?: string };

  function send(event: unknown, caller: Caller = {}) {
    return request(harness.app, `${fixture.basePath}/openlineage/api/v1/lineage`, {
      method: 'POST',
      ...(caller.token ? { token: caller.token } : { cookie: caller.cookie ?? fixture.editor.cookie }),
      body: event,
    });
  }

  const SHARDS = [
    { path: 'podcasts/2026-11-06/shard-b.tar', size: 20, sha256: 'b'.repeat(64), uri: 's3://raw/b.tar' },
    { path: 'podcasts/2026-11-06/shard-a.tar', size: 10, sha256: 'c'.repeat(64), uri: 's3://raw/a.tar' },
  ];

  /** web側と同じ形のmanifestのdigest（pathの順のJSON、空白なし）。 */
  function manifestDigest(files: Array<{ path: string; size: number; sha256: string }>): string {
    const canonical = [...files]
      .sort((left, right) => Buffer.compare(Buffer.from(left.path), Buffer.from(right.path)))
      .map((file) => ({ path: file.path, sha256: file.sha256, size: file.size }));
    return `sha256:${createHash('sha256').update(JSON.stringify(canonical)).digest('hex')}`;
  }

  function outputDataset(
    version: string,
    overrides: { uri?: string; digest?: string; files?: unknown[] } = {},
  ) {
    return {
      namespace: 'audio-ingest',
      name: 'podcasts',
      facets: {
        version: { _producer: PRODUCER, _schemaURL: SCHEMA_URL, datasetVersion: version },
        mmt_datasetVersion: {
          _producer: PRODUCER,
          _schemaURL: SCHEMA_URL,
          uri: overrides.uri ?? `s3://dataset/_manifests/podcasts/${version}.json`,
          digest: overrides.digest ?? DIGEST,
          metadata: { shards: 3 },
          ...(overrides.files ? { files: overrides.files } : {}),
        },
      },
    };
  }

  function event(
    eventType: 'START' | 'RUNNING' | 'COMPLETE' | 'FAIL' | 'ABORT' | 'OTHER',
    options: {
      runId: string;
      eventTime?: string;
      inputs?: unknown[];
      outputs?: unknown[];
      jobName?: string;
      parameters?: Record<string, unknown>;
    },
  ) {
    return {
      eventType,
      eventTime: options.eventTime ?? (eventType === 'START' ? STARTED_AT : ENDED_AT),
      producer: PRODUCER,
      schemaURL: SCHEMA_URL,
      run: {
        runId: options.runId,
        facets: {
          nominalTime: {
            _producer: PRODUCER,
            _schemaURL: SCHEMA_URL,
            nominalStartTime: '2026-11-06T00:00:00+09:00',
          },
          ...(options.parameters
            ? { mmt_run: { _producer: PRODUCER, _schemaURL: SCHEMA_URL, parameters: options.parameters } }
            : {}),
        },
      },
      job: { namespace: 'audio-ingest', name: options.jobName ?? 'ingest.podcasts', facets: {} },
      inputs: options.inputs ?? [],
      outputs: options.outputs ?? [],
    };
  }

  async function run(runId: string): Promise<Run> {
    return entity<Run>(
      await request(harness.app, `${fixture.basePath}/runs/${runId}`, { cookie: fixture.editor.cookie }),
      200,
    );
  }

  it('STARTでRunを作り、COMPLETEで出力のバージョンを作ってLineageに出す', async () => {
    const runId = randomUUID();
    const started = await entity<OpenLineageIngestResult>(await send(event('START', { runId })), 201);
    expect(started).toMatchObject({ runId, runCreated: true, runStatus: 'running' });

    const created = await run(runId);
    expect(created).toMatchObject({
      name: 'ingest.podcasts 2026-11-06',
      kind: 'processing',
      status: 'running',
      startedAt: STARTED_AT,
      syncOrigin: 'openlineage',
    });
    expect(created.tags).toMatchObject({
      'openlineage.job.namespace': 'audio-ingest',
      'openlineage.job.name': 'ingest.podcasts',
    });

    const completed = await entity<OpenLineageIngestResult>(
      await send(event('COMPLETE', { runId, outputs: [outputDataset('2026-11-06')] })),
      200,
    );
    expect(completed).toMatchObject({ runId, runCreated: false, runStatus: 'finished' });
    expect(completed.outputDatasetVersionIds).toHaveLength(1);
    const [versionId] = completed.outputDatasetVersionIds;

    const ended = await run(runId);
    expect(ended).toMatchObject({ status: 'finished', endedAt: ENDED_AT });
    expect(ended.outputDatasetVersionIds).toEqual([versionId]);

    const graph = await entity<LineageGraph>(
      await request(harness.app, `${fixture.basePath}/lineage`, { cookie: fixture.editor.cookie }),
      200,
    );
    expect(graph.nodes).toContainEqual(
      expect.objectContaining({ id: versionId, kind: 'datasetVersion', label: 'podcasts 2026-11-06' }),
    );
    expect(graph.edges).toContainEqual({ source: runId, target: versionId, relation: 'output' });
  });

  it('同じイベントを送り直しても、Runもバージョンも増えない', async () => {
    const runId = randomUUID();
    const complete = event('COMPLETE', { runId, outputs: [outputDataset('2026-11-06')] });
    const first = await entity<OpenLineageIngestResult>(await send(complete), 201);
    const again = await entity<OpenLineageIngestResult>(await send(complete), 200);
    expect(again).toEqual({ ...first, runCreated: false });
    const datasets = await entity<{ items: Dataset[] }>(
      await request(harness.app, `${fixture.basePath}/datasets`, { cookie: fixture.editor.cookie }),
      200,
    );
    expect(datasets.items).toHaveLength(1);
  });

  it('次のRunが同じバージョンを入力にすると、Lineageでたどれる', async () => {
    const acquisition = randomUUID();
    const produced = await entity<OpenLineageIngestResult>(
      await send(event('COMPLETE', { runId: acquisition, outputs: [outputDataset('2026-11-06')] })),
      201,
    );
    const preprocessing = randomUUID();
    const consumed = await entity<OpenLineageIngestResult>(
      await send(
        event('START', {
          runId: preprocessing,
          jobName: 'preprocessing.podcasts',
          inputs: [
            {
              namespace: 'audio-ingest',
              name: 'podcasts',
              facets: { version: { datasetVersion: '2026-11-06' } },
            },
          ],
        }),
      ),
      201,
    );
    expect(consumed.inputDatasetVersionIds).toEqual(produced.outputDatasetVersionIds);
    expect((await run(preprocessing)).inputDatasetVersionIds).toEqual(produced.outputDatasetVersionIds);
  });

  it('同じラベルで中身の違うバージョンと、終わったRunへの追加と、違う終わり方は409', async () => {
    const runId = randomUUID();
    await entity(await send(event('COMPLETE', { runId, outputs: [outputDataset('2026-11-06')] })), 201);

    const otherRun = randomUUID();
    const conflicting = await send(
      event('COMPLETE', {
        runId: otherRun,
        outputs: [outputDataset('2026-11-06', { digest: 'b'.repeat(64) })],
      }),
    );
    expect(conflicting.status).toBe(409);
    expect(await conflicting.json()).toMatchObject({ code: 'openlineage_dataset_version_conflict' });

    const late = await send(event('COMPLETE', { runId, outputs: [outputDataset('2026-11-07')] }));
    expect(late.status).toBe(409);
    expect(await late.json()).toMatchObject({ code: 'openlineage_run_ended' });

    const failed = await send(event('FAIL', { runId }));
    expect(failed.status).toBe(409);
    expect(await failed.json()).toMatchObject({ code: 'openlineage_status_conflict' });
  });

  it('FAILはエラーの文を残してRunを失敗にし、出力は作らない', async () => {
    const runId = randomUUID();
    await entity(await send(event('START', { runId })), 201);
    const failure = event('FAIL', { runId, outputs: [outputDataset('2026-11-06')] });
    failure.run.facets = {
      ...failure.run.facets,
      errorMessage: { message: 'upload failed', programmingLanguage: 'python' },
    } as typeof failure.run.facets;
    const result = await entity<OpenLineageIngestResult>(await send(failure), 200);
    expect(result).toMatchObject({ runStatus: 'failed', outputDatasetVersionIds: [] });
    expect(await run(runId)).toMatchObject({ status: 'failed', error: 'upload failed' });
  });

  it('mmt_runの設定はRunのパラメータになり、記録済みの設定を変えるイベントは409', async () => {
    const runId = randomUUID();
    const settings = { config: { languages: ['ja', 'en'], bitrate: 64 }, commit: 'abc123' };
    await entity(await send(event('START', { runId, parameters: settings })), 201);
    expect((await run(runId)).parameters).toEqual(settings);

    // 送り直しと、新しい設定の追加は通る。
    await entity(await send(event('RUNNING', { runId, parameters: { ...settings, host: 'worker-1' } })), 200);
    expect((await run(runId)).parameters).toEqual({ ...settings, host: 'worker-1' });

    const changed = await send(event('RUNNING', { runId, parameters: { commit: 'def456' } }));
    expect(changed.status).toBe(409);
    expect(await changed.json()).toMatchObject({ code: 'openlineage_parameter_conflict', keys: ['commit'] });
  });

  it('ファイルの一覧つきの出力は、一覧から計算したdigestと一致するときだけ作り、一覧を読める', async () => {
    const digest = manifestDigest(SHARDS);
    const completed = await entity<OpenLineageIngestResult>(
      await send(
        event('COMPLETE', {
          runId: randomUUID(),
          outputs: [outputDataset('2026-11-06', { digest, files: SHARDS })],
        }),
      ),
      201,
    );
    const [versionId] = completed.outputDatasetVersionIds;
    const datasets = await entity<{ items: Dataset[] }>(
      await request(harness.app, `${fixture.basePath}/datasets`, { cookie: fixture.editor.cookie }),
      200,
    );
    const datasetPath = `${fixture.basePath}/datasets/${datasets.items[0]!.id}/versions`;
    const versions = await entity<{ items: DatasetVersion[] }>(
      await request(harness.app, datasetPath, { cookie: fixture.viewer.cookie }),
      200,
    );
    const version = versions.items.find((item) => item.id === versionId);
    expect(version).toMatchObject({ contentKind: 'reference', digest, fileCount: 2, totalSize: 30 });
    const files = await entity<DatasetReferenceFilePage>(
      await request(harness.app, `${datasetPath}/${versionId}/reference-files?limit=1`, {
        cookie: fixture.viewer.cookie,
      }),
      200,
    );
    expect(files.items).toEqual([
      { path: 'podcasts/2026-11-06/shard-a.tar', size: 10, sha256: 'c'.repeat(64), uri: 's3://raw/a.tar' },
    ]);
    expect(files.nextCursor).toBeDefined();

    const mismatch = await send(
      event('COMPLETE', {
        runId: randomUUID(),
        outputs: [outputDataset('2026-11-07', { digest: `sha256:${DIGEST}`, files: SHARDS })],
      }),
    );
    expect(mismatch.status).toBe(422);
    expect(await mismatch.json()).toMatchObject({ code: 'dataset_digest_mismatch', expectedDigest: digest });

    const duplicated = [SHARDS[0], SHARDS[0]];
    const duplicate = await send(
      event('COMPLETE', {
        runId: randomUUID(),
        outputs: [outputDataset('2026-11-08', { digest: manifestDigest(duplicated as typeof SHARDS), files: duplicated })],
      }),
    );
    expect(duplicate.status).toBe(422);
    expect(await duplicate.json()).toMatchObject({ code: 'dataset_file_path_duplicate' });
  });

  it('バージョンの名前やuri・digestの無い出力と、登録の無い入力は422', async () => {
    const withoutContent = await send(
      event('COMPLETE', {
        runId: randomUUID(),
        outputs: [{ namespace: 'audio-ingest', name: 'podcasts', facets: {} }],
      }),
    );
    expect(withoutContent.status).toBe(422);
    expect(await withoutContent.json()).toMatchObject({ code: 'openlineage_output_version_required' });

    const badDigest = await send(
      event('COMPLETE', { runId: randomUUID(), outputs: [outputDataset('2026-11-06', { digest: 'abc' })] }),
    );
    expect(badDigest.status).toBe(422);
    expect(await badDigest.json()).toMatchObject({ code: 'dataset_digest_invalid' });

    const unknownInput = await send(
      event('START', {
        runId: randomUUID(),
        inputs: [{ namespace: 'audio-ingest', name: 'podcasts', facets: { version: { datasetVersion: '1999-01-01' } } }],
      }),
    );
    expect(unknownInput.status).toBe(422);
    expect(await unknownInput.json()).toMatchObject({ code: 'openlineage_input_not_found' });
  });

  it('別の利用者のRunのIDは409で、registry:writeの無いtokenは出力を作れない', async () => {
    const runId = randomUUID();
    await entity(await send(event('START', { runId })), 201);
    const takeover = await send(event('COMPLETE', { runId }), { cookie: fixture.administrator.cookie });
    expect(takeover.status).toBe(409);
    expect(await takeover.json()).toMatchObject({ code: 'openlineage_run_conflict' });

    const runsOnly = (
      await entity<{ token: string }>(
        await request(harness.app, '/api/tokens', {
          method: 'POST',
          cookie: fixture.editor.cookie,
          body: { name: 'OpenLineage test', projectId: fixture.project.id, scopes: ['runs:write'] },
        }),
      )
    ).token;
    const denied = await send(event('COMPLETE', { runId: randomUUID(), outputs: [outputDataset('2026-11-06')] }), {
      token: runsOnly,
    });
    expect(denied.status).toBe(403);
    expect(await denied.json()).toMatchObject({ code: 'scope_required' });
    expect((await send(event('START', { runId: randomUUID() }), { token: runsOnly })).status).toBe(201);

    const viewer = await send(event('START', { runId: randomUUID() }), { cookie: fixture.viewer.cookie });
    expect(viewer.status).toBe(403);
  });
});
