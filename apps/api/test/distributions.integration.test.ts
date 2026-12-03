import { createHash } from 'node:crypto';
import type {
  Distribution,
  DistributionHistory,
  DistributionKeyList,
  DistributionQueryResult,
  Run,
} from '@mmt/contracts';
import {
  distributionHistorySchema,
  distributionKeyListSchema,
  distributionListSchema,
  distributionQueryResultSchema,
} from '@mmt/contracts/schemas';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { executionFixture, projectFixture } from './fixtures.js';
import { createHarness, entity, errorCode, request, testDatabaseUrl, type Harness } from './harness.js';
import { claimJobOfRun, finishClaimedJob } from './workerFixtures.js';

type Fixture = Awaited<ReturnType<typeof executionFixture>>;
type Credential = { cookie?: string; token?: string };
type Item = Record<string, unknown>;
/** Projectの道と、そのProjectのeditor。 */
type ProjectPath = { basePath: string; editor: { cookie: string } };

const RECORDED_AT = '2026-03-01T00:00:00.000Z';
// 同じ記録先へ同時に送る要求の値。テストのDBのpool（12接続）に、ロックを持つ接続と待ちを
// 数える接続を足しても収まる数にする。
const CONCURRENT_VALUES = [1, 2, 3, 4, 5, 6];
// 要求が記録先のロックを待つようになるまでの上限。ほかのテストのファイルとDBを共有するので、
// vi.waitForの既定（1秒）より長く取る。
const LOCK_WAIT_TIMEOUT_MS = 10_000;
// 同時に送るテストの上限。ロックを待つまでの上限に、放したあと要求が1つずつ進む時間を足す。
const CONCURRENT_RECORD_TEST_TIMEOUT_MS = LOCK_WAIT_TIMEOUT_MS + 20_000;

/** 言語ごとの時間（カテゴリ）。 */
function languageHours(step: number, hours: Record<string, number>, extra: Item = {}): Item {
  return {
    key: 'language_hours',
    kind: 'categorical',
    unit: 'hours',
    step,
    categories: Object.entries(hours).map(([label, value]) => ({ label, value })),
    ...extra,
  };
}

/** 区間の長さ（ヒストグラム）。 */
function segmentSeconds(step: number, edges: number[], values: number[], extra: Item = {}): Item {
  return { key: 'segment_seconds', kind: 'histogram', unit: 'count', step, edges, values, ...extra };
}

describe.skipIf(!testDatabaseUrl)('分布（独立PostgreSQL）', () => {
  let harness: Harness;
  let fixture: Fixture;
  let run: Run;
  beforeAll(async () => {
    harness = await createHarness();
  });
  beforeEach(async () => {
    await harness.reset();
    fixture = await executionFixture(harness);
    // Jobを付けられるよう、fixtureのModelVersionを使うRunにする。
    run = await fixture.newRun('baseline', 'training');
  });
  afterAll(async () => {
    await harness?.close();
  });

  async function newRun(name: string, tags: Record<string, string> = {}): Promise<Run> {
    return entity<Run>(
      await request(harness.app, `${fixture.basePath}/runs`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { experimentId: fixture.experiment.id, name, kind: 'training', tags },
      }),
    );
  }

  function recordRun(runId: string, items: Item[], credential: Credential = { cookie: fixture.editor.cookie }) {
    return request(harness.app, `${fixture.basePath}/runs/${runId}/distributions`, {
      method: 'POST',
      ...credential,
      body: { items },
    });
  }

  async function recordedRun(runId: string, items: Item[]): Promise<Distribution[]> {
    return distributionListSchema.parse(await entity(await recordRun(runId, items))).items;
  }

  async function postQuery(body: Item, credential: Credential = { cookie: fixture.viewer.cookie }) {
    return request(harness.app, `${fixture.basePath}/distributions/query`, {
      method: 'POST',
      ...credential,
      body,
    });
  }

  async function queried(body: Item): Promise<DistributionQueryResult> {
    return distributionQueryResultSchema.parse(await entity(await postQuery(body), 200));
  }

  async function keys(body: Item, credential: Credential = { cookie: fixture.viewer.cookie }) {
    return request(harness.app, `${fixture.basePath}/distributions/keys`, {
      method: 'POST',
      ...credential,
      body,
    });
  }

  async function storedCount(): Promise<number> {
    const counted = await harness.database.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM distributions',
    );
    return counted.rows[0]!.count;
  }

  /** `project`（既定はfixtureのProject）にDatasetとそのバージョンを作る。`sourceRunId`は生成元のRun。 */
  async function datasetVersion(name = 'Corpus', project: ProjectPath = fixture, sourceRunId?: string) {
    const dataset = await entity<{ id: string }>(
      await request(harness.app, `${project.basePath}/datasets`, {
        method: 'POST',
        cookie: project.editor.cookie,
        body: { name },
      }),
    );
    const version = await entity<{ id: string }>(
      await request(harness.app, `${project.basePath}/datasets/${dataset.id}/versions`, {
        method: 'POST',
        cookie: project.editor.cookie,
        body: {
          version: 'v1',
          uri: `s3://example-bucket/${name}/v1.json`,
          digest: `sha256:${createHash('sha256').update(name).digest('hex')}`,
          ...(sourceRunId ? { sourceRunId } : {}),
        },
      }),
    );
    return {
      datasetId: dataset.id,
      versionId: version.id,
      path: `${project.basePath}/datasets/${dataset.id}/versions/${version.id}/distributions`,
    };
  }

  const versionItem = (hours: Record<string, number>, extra: Item = {}): Item => {
    const { step: _step, ...item } = languageHours(0, hours, extra);
    return item;
  };

  function recordVersion(
    version: { path: string },
    items: Item[],
    credential: Credential = { cookie: fixture.editor.cookie },
  ) {
    return request(harness.app, version.path, { method: 'POST', ...credential, body: { items } });
  }

  async function recordedVersion(version: { path: string }, items: Item[]): Promise<Distribution[]> {
    return distributionListSchema.parse(await entity(await recordVersion(version, items))).items;
  }

  /** `holderPid`の接続のロックを、直接か、先に待つ接続を挟んで待っている接続の数。 */
  async function countSessionsWaitingBehind(holderPid: number): Promise<number> {
    const waiting = await harness.database.query<{ count: number }>(
      `WITH RECURSIVE waiting(pid) AS (
        SELECT pid FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))
        UNION
        SELECT activity.pid FROM pg_stat_activity activity
        JOIN waiting ON waiting.pid=ANY(pg_blocking_pids(activity.pid))
      )
      SELECT count(*)::int AS count FROM waiting`,
      [holderPid],
    );
    return waiting.rows[0]!.count;
  }

  /**
   * 記録先の行をテストの接続でロックしたまま要求を送り、どの要求もそのロックを待つようになってから
   * 放す。記録先をロックして1つずつ進める作りなら、要求は記録済みかの確かめの前で待つ。ロックが
   * 無ければ確かめのあとの保存（外部キーの確かめ）で待つので、放したときに入れ違いが必ず起きる。
   */
  async function sendWhileHoldingRowLock(
    target: { table: 'runs' | 'dataset_versions'; id: string },
    send: () => Promise<Response>[],
  ): Promise<Response[]> {
    const holder = await harness.database.connect();
    try {
      await holder.query('BEGIN');
      await holder.query(`SELECT 1 FROM ${target.table} WHERE id=$1 FOR UPDATE`, [target.id]);
      const { pid } = (await holder.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]!;
      const pending = Promise.all(send());
      await vi.waitFor(
        async () => expect(await countSessionsWaitingBehind(pid)).toBe(CONCURRENT_VALUES.length),
        { timeout: LOCK_WAIT_TIMEOUT_MS },
      );
      await holder.query('COMMIT');
      return await pending;
    } finally {
      await holder.query('ROLLBACK').catch(() => undefined);
      holder.release();
    }
  }

  /**
   * 同じ記録先に違う内容を同時に送ったとき、記録済みかの確かめと保存の間に別の要求が入らないこと
   * （RunかDatasetVersionのロック）を確かめる。入れば、一意索引に当たって409 already_exists になる。
   */
  async function expectOneRecordedAndOthersConflicting(responses: Response[]): Promise<void> {
    expect(responses.map((response) => response.status).sort()).toEqual([
      201,
      ...CONCURRENT_VALUES.slice(1).map(() => 409),
    ]);
    for (const response of responses.filter((candidate) => candidate.status === 409))
      expect(await errorCode(response)).toBe('distribution_conflict');
    expect(await storedCount()).toBe(1);
  }

  /** Runの分布の推移。既定はfixtureのProjectのbaselineのRun。 */
  function history(query: string, target: { basePath: string; runId: string } = { basePath: fixture.basePath, runId: run.id }) {
    return request(harness.app, `${target.basePath}/runs/${target.runId}/distributions/history?${query}`, {
      cookie: fixture.viewer.cookie,
    });
  }

  describe('Runへの記録', () => {
    it('要求の順に記録を返し、同じ内容の再送は記録済みを返して増やさない', async () => {
      const items = [
        languageHours(0, { ja: 10, en: 30 }, { timestamp: RECORDED_AT }),
        segmentSeconds(0, [0, 1, 2, 4], [3, 0, 7]),
      ];
      const first = await recordedRun(run.id, items);
      expect(first.map((item) => [item.key, item.kind, item.source])).toEqual([
        ['language_hours', 'categorical', { kind: 'run', runId: run.id, step: 0 }],
        ['segment_seconds', 'histogram', { kind: 'run', runId: run.id, step: 0 }],
      ]);
      expect(first[0]).toMatchObject({
        projectId: fixture.project.id,
        unit: 'hours',
        valueType: 'amount',
        categories: [
          { label: 'ja', value: 10 },
          { label: 'en', value: 30 },
        ],
        timestamp: RECORDED_AT,
      });
      expect(first[1]).toMatchObject({ edges: [0, 1, 2, 4], values: [3, 0, 7] });

      // timestampは比べないので、後送りで時刻だけが違っても同じ記録。valueTypeを明示しても同じ。
      const resent = await recordedRun(run.id, [
        segmentSeconds(0, [0, 1, 2, 4], [3, 0, 7]),
        languageHours(0, { ja: 10, en: 30 }, { valueType: 'amount', timestamp: '2026-03-02T00:00:00Z' }),
      ]);
      expect(resent.map((item) => item.id)).toEqual([first[1]!.id, first[0]!.id]);
      expect(resent[1]!.timestamp).toBe(RECORDED_AT);
      expect(await storedCount()).toBe(2);
      // 記録は不変で、DBのtriggerが更新を拒む。
      await expect(
        harness.database.query("UPDATE distributions SET unit='minutes' WHERE run_id=$1", [run.id]),
      ).rejects.toMatchObject({ code: '23514' });
    });

    it('同じkeyとstepに違う内容は409 distribution_conflict（keyとstepを返す）', async () => {
      await recordedRun(run.id, [languageHours(3, { ja: 10 })]);
      for (const changed of [
        languageHours(3, { ja: 11 }),
        languageHours(3, { ja: 10 }, { unit: 'minutes' }),
        languageHours(3, { ja: 10 }, { valueType: 'score' }),
      ]) {
        const response = await recordRun(run.id, [languageHours(4, { ja: 1 }), changed]);
        expect(response.status).toBe(409);
        expect(await response.json()).toMatchObject({
          code: 'distribution_conflict',
          key: 'language_hours',
          step: 3,
        });
      }
      // 409の要求は何も保存しない。
      expect(await storedCount()).toBe(1);
    });

    it('要求の中の重複は422 distribution_duplicate_item、規則の違反は422 distribution_invalid', async () => {
      const duplicate = await recordRun(run.id, [languageHours(0, { ja: 1 }), languageHours(0, { en: 1 })]);
      expect(duplicate.status).toBe(422);
      expect(await duplicate.json()).toMatchObject({
        code: 'distribution_duplicate_item',
        index: 1,
        key: 'language_hours',
        step: 0,
      });
      const invalid = await recordRun(run.id, [
        languageHours(0, { ja: 1 }),
        segmentSeconds(0, [0, 2, 1], [1, 1]),
      ]);
      expect(invalid.status).toBe(422);
      expect(await invalid.json()).toMatchObject({ code: 'distribution_invalid', index: 1, field: 'edges.2' });
      const negative = await recordRun(run.id, [languageHours(0, { ja: -1 })]);
      expect(await errorCode(negative)).toBe('distribution_invalid');
      // 形の誤り（stepが無い、項目が0件）はinvalid_request。
      expect(await errorCode(await recordRun(run.id, [{ ...languageHours(0, { ja: 1 }), step: -1 }]))).toBe(
        'invalid_request',
      );
      expect(await errorCode(await recordRun(run.id, []))).toBe('invalid_request');
      expect(await storedCount()).toBe(0);
    });

    it('NULや対になっていないサロゲートを含むkey・unit・ラベルは422 distribution_invalidで、何も保存しない', async () => {
      // pgは対になっていないサロゲートをU+FFFDに置き換え、NULはtextもjsonbも拒む。DBに渡す前に断る。
      for (const [item, field] of [
        [languageHours(0, { ja: 1 }, { key: 'k\ud800' }), 'key'],
        [languageHours(0, { ja: 1 }, { key: 'k\u0000' }), 'key'],
        [languageHours(0, { ja: 1 }, { unit: 'h\u0000' }), 'unit'],
        [languageHours(0, { ja: 1 }, { unit: 'h\ud800' }), 'unit'],
        [languageHours(0, { ja: 1, 'a\u0000b': 2 }), 'categories.1.label'],
        [languageHours(0, { ja: 1, 'a\ud800': 2 }), 'categories.1.label'],
      ] as const) {
        // 同じ内容を2回送っても、2回とも同じ422になる（保存済みと見なして409にしない）。
        for (const _attempt of [1, 2]) {
          const response = await recordRun(run.id, [item]);
          expect(response.status, field).toBe(422);
          expect(await response.json()).toMatchObject({ code: 'distribution_invalid', index: 0, field });
        }
      }
      expect(await storedCount()).toBe(0);
    });

    it('同じkeyとstepに違う内容を同時に送ると、1つだけが201で、ほかは409 distribution_conflict', async () => {
      const responses = await sendWhileHoldingRowLock({ table: 'runs', id: run.id }, () =>
        CONCURRENT_VALUES.map((value) => recordRun(run.id, [languageHours(0, { ja: value })])),
      );
      await expectOneRecordedAndOthersConflicting(responses);
    }, CONCURRENT_RECORD_TEST_TIMEOUT_MS);

    it('記録の時刻が300秒より先なら422 sync_timestamp_in_future', async () => {
      const future = new Date(Date.now() + 3600_000).toISOString();
      const response = await recordRun(run.id, [languageHours(0, { ja: 1 }, { timestamp: future })]);
      expect(response.status).toBe(422);
      expect(await response.json()).toMatchObject({
        code: 'sync_timestamp_in_future',
        field: 'items.0.timestamp',
      });
    });

    it('viewerは403、別のProjectのRunは404', async () => {
      const viewer = await recordRun(run.id, [languageHours(0, { ja: 1 })], { cookie: fixture.viewer.cookie });
      expect(viewer.status).toBe(403);
      const other = await projectFixture(harness);
      const otherRun = await entity<Run>(
        await request(harness.app, `${other.basePath}/runs`, {
          method: 'POST',
          cookie: other.editor.cookie,
          body: { experimentId: other.experiment.id, name: 'other', kind: 'training' },
        }),
      );
      expect((await recordRun(otherRun.id, [languageHours(0, { ja: 1 })])).status).toBe(404);
      expect((await postQuery({ runIds: [run.id, otherRun.id], key: 'language_hours', combine: 'none' })).status).toBe(
        404,
      );
    });
  });

  describe('Job token と終端', () => {
    const claimJob = (target: Run) =>
      claimJobOfRun(harness, fixture, { runId: target.id, workerId: 'distribution-worker' });

    it('Job tokenは自分のRunに記録してkeyの最大のstepを読め、他のRunへの記録は403', async () => {
      const otherRun = await newRun('other');
      const workerJob = await claimJob(run);
      const token = { token: workerJob.jobToken! };
      expect((await recordRun(run.id, [languageHours(7, { ja: 1 })], token)).status).toBe(201);
      const summary = distributionKeyListSchema.parse(
        await entity(await keys({ runIds: [run.id] }, token), 200),
      );
      expect(summary.items).toEqual([
        { key: 'language_hours', kind: 'categorical', unit: 'hours', valueType: 'amount', sourceCount: 1, maxStep: 7 },
      ]);
      expect((await postQuery({ runIds: [run.id], key: 'language_hours', combine: 'none' }, token)).status).toBe(200);
      const denied = await recordRun(otherRun.id, [languageHours(0, { ja: 1 })], token);
      expect(denied.status).toBe(403);
      expect(await errorCode(denied)).toBe('job_token_forbidden');
    });

    it('Job tokenは自分のRunを生成元にしたDatasetVersionに記録でき、ほかのDatasetVersionへは403', async () => {
      const own = await datasetVersion('Own', fixture, run.id);
      const unrelated = await datasetVersion('Unrelated');
      const token = { token: (await claimJob(run)).jobToken! };
      expect((await recordVersion(own, [versionItem({ ja: 1 })], token)).status).toBe(201);
      const denied = await recordVersion(unrelated, [versionItem({ ja: 1 })], token);
      expect(denied.status).toBe(403);
      expect(await errorCode(denied)).toBe('job_token_forbidden');
      // ガードは経路の検証より前に動く。UUIDでないIDもDBの失敗ではなく403になる。
      const malformed = { path: `${fixture.basePath}/datasets/not-a-uuid/versions/${own.versionId}/distributions` };
      expect((await recordVersion(malformed, [versionItem({ ja: 1 })], token)).status).toBe(403);
    });

    it('Jobの終わったRunへの新しい記録は409 run_finalized、同じ内容の再送は記録済みを返す', async () => {
      const [recorded] = await recordedRun(run.id, [languageHours(0, { ja: 1 })]);
      await finishClaimedJob(harness, fixture, await claimJob(run));
      const finalized = await recordRun(run.id, [languageHours(1, { ja: 2 })]);
      expect(finalized.status).toBe(409);
      expect(await errorCode(finalized)).toBe('run_finalized');
      const resent = await recordedRun(run.id, [languageHours(0, { ja: 1 })]);
      expect(resent.map((item) => item.id)).toEqual([recorded!.id]);
    });
  });

  describe('別のProject', () => {
    async function otherProject() {
      const other = await projectFixture(harness);
      const otherRun = await entity<Run>(
        await request(harness.app, `${other.basePath}/runs`, {
          method: 'POST',
          cookie: other.editor.cookie,
          body: { experimentId: other.experiment.id, name: 'other', kind: 'training' },
        }),
      );
      await entity(
        await request(harness.app, `${other.basePath}/runs/${otherRun.id}/distributions`, {
          method: 'POST',
          cookie: other.editor.cookie,
          body: { items: [languageHours(0, { ja: 1 })] },
        }),
      );
      const otherVersion = await datasetVersion('Other', other);
      await recordedVersion(otherVersion, [versionItem({ ja: 1 })]);
      return { other, otherRun, otherVersion };
    }

    // fixtureのeditor・viewerは別のProjectにも同じroleで入っている。404はProjectの権限ではなく、
    // 対象がURLのProjectに無いことから来る。
    it('keys・query・historyは、別のProjectのRun・DatasetVersionが混じれば404', async () => {
      const { otherRun, otherVersion } = await otherProject();
      await recordedRun(run.id, [languageHours(0, { ja: 1 })]);
      const ownVersion = await datasetVersion();
      await recordedVersion(ownVersion, [versionItem({ ja: 1 })]);
      expect((await keys({ runIds: [run.id] })).status).toBe(200);
      expect((await keys({ runIds: [run.id, otherRun.id] })).status).toBe(404);
      expect((await keys({ datasetVersionIds: [ownVersion.versionId] })).status).toBe(200);
      expect((await keys({ datasetVersionIds: [ownVersion.versionId, otherVersion.versionId] })).status).toBe(404);
      const datasetVersionIds = [ownVersion.versionId, otherVersion.versionId];
      for (const combine of ['none', 'sum'])
        expect((await postQuery({ datasetVersionIds, key: 'language_hours', combine })).status).toBe(404);
      expect((await history('key=language_hours')).status).toBe(200);
      expect((await history('key=language_hours', { basePath: fixture.basePath, runId: otherRun.id })).status).toBe(
        404,
      );
    });

    it('DatasetVersionの分布は、別のProjectの道からは読めず、記録も削除もできない（404）', async () => {
      const { other, otherVersion } = await otherProject();
      const [otherDistribution] = distributionListSchema.parse(
        await entity(await request(harness.app, otherVersion.path, { cookie: fixture.viewer.cookie }), 200),
      ).items;
      // 別のProjectのDatasetとバージョンを、fixtureのProjectの道から指す。
      const crossed = `${fixture.basePath}/datasets/${otherVersion.datasetId}/versions/${otherVersion.versionId}/distributions`;
      expect((await request(harness.app, crossed, { cookie: fixture.viewer.cookie })).status).toBe(404);
      expect((await recordVersion({ path: crossed }, [versionItem({ en: 1 }, { key: 'other_key' })])).status).toBe(404);
      expect(
        (await request(harness.app, `${crossed}/${otherDistribution!.id}`, {
          method: 'DELETE',
          cookie: fixture.editor.cookie,
        })).status,
      ).toBe(404);
      // fixtureのProjectの分布を、別のProjectの道から消そうとしても404。
      const ownVersion = await datasetVersion();
      const [ownDistribution] = await recordedVersion(ownVersion, [versionItem({ ja: 1 })]);
      expect(
        (await request(
          harness.app,
          `${other.basePath}/datasets/${ownVersion.datasetId}/versions/${ownVersion.versionId}/distributions/${ownDistribution!.id}`,
          { method: 'DELETE', cookie: fixture.editor.cookie },
        )).status,
      ).toBe(404);
      // 別のProjectの記録1つと、fixtureのProjectの記録1つ、他ProjectのRunの記録1つが残る。
      expect(await storedCount()).toBe(3);
    });
  });

  describe('DatasetVersionへの記録と削除', () => {
    it('keyごとに記録し、同じ内容は記録済みを返し、違う内容は409、一覧はkey順', async () => {
      const version = await datasetVersion();
      const post = (items: Item[], credential?: Credential) => recordVersion(version, items, credential);
      const histogram = { key: 'duration_seconds', kind: 'histogram', edges: [0, 5, 10], values: [4, 1] };
      const created = await recordedVersion(version, [versionItem({ ja: 3, en: 9 }), histogram]);
      expect(created.map((item) => item.source)).toEqual([
        { kind: 'dataset_version', datasetVersionId: version.versionId },
        { kind: 'dataset_version', datasetVersionId: version.versionId },
      ]);
      const resent = await recordedVersion(version, [versionItem({ ja: 3, en: 9 })]);
      expect(resent[0]!.id).toBe(created[0]!.id);
      const conflict = await post([versionItem({ ja: 4 })]);
      expect(conflict.status).toBe(409);
      expect(await conflict.json()).toMatchObject({ code: 'distribution_conflict', key: 'language_hours', step: null });
      expect((await post([versionItem({ ja: 1 }), versionItem({ en: 1 })])).status).toBe(422);
      expect((await post([versionItem({ ja: 1 })], { cookie: fixture.viewer.cookie })).status).toBe(403);
      const listed = distributionListSchema.parse(
        await entity(await request(harness.app, version.path, { cookie: fixture.viewer.cookie }), 200),
      );
      expect(listed.items.map((item) => item.key)).toEqual(['duration_seconds', 'language_hours']);
    });

    it('同じkeyに違う内容を同時に送ると、1つだけが201で、ほかは409 distribution_conflict', async () => {
      const version = await datasetVersion();
      const responses = await sendWhileHoldingRowLock({ table: 'dataset_versions', id: version.versionId }, () =>
        CONCURRENT_VALUES.map((value) => recordVersion(version, [versionItem({ ja: value })])),
      );
      await expectOneRecordedAndOthersConflicting(responses);
    }, CONCURRENT_RECORD_TEST_TIMEOUT_MS);

    it('archiveしたDatasetのバージョンにも記録でき、別のDatasetの道からは404', async () => {
      const version = await datasetVersion();
      await entity(
        await request(harness.app, `${fixture.basePath}/datasets/${version.datasetId}`, {
          method: 'PATCH',
          cookie: fixture.editor.cookie,
          body: { archived: true },
        }),
        200,
      );
      expect((await recordVersion(version, [versionItem({ ja: 1 })])).status).toBe(201);
      const other = await datasetVersion('Other');
      const mismatched = `${fixture.basePath}/datasets/${other.datasetId}/versions/${version.versionId}/distributions`;
      expect((await request(harness.app, mismatched, { cookie: fixture.viewer.cookie })).status).toBe(404);
    });

    it('分布を消すと監査ログに残り、viewerは消せず、無い分布は404', async () => {
      const version = await datasetVersion();
      const [created] = await recordedVersion(version, [versionItem({ ja: 1 })]);
      const remove = (credential: Credential) =>
        request(harness.app, `${version.path}/${created!.id}`, { method: 'DELETE', ...credential });
      expect((await remove({ cookie: fixture.viewer.cookie })).status).toBe(403);
      expect((await remove({ cookie: fixture.editor.cookie })).status).toBe(204);
      expect((await remove({ cookie: fixture.editor.cookie })).status).toBe(404);
      expect(await storedCount()).toBe(0);
      const events = await harness.database.query<{ outcome: string; details: Record<string, unknown> }>(
        `SELECT outcome,details FROM audit_events WHERE action='dataset.version.distribution.delete'
        ORDER BY occurred_at,id`,
      );
      expect(events.rows).toEqual([
        { outcome: 'denied', details: expect.objectContaining({ code: 'project_forbidden' }) },
        {
          outcome: 'success',
          details: {
            datasetId: version.datasetId,
            datasetVersionId: version.versionId,
            key: 'language_hours',
            kind: 'categorical',
          },
        },
      ]);
      // 消したkeyには、違う内容を付け直せる。
      expect((await recordVersion(version, [versionItem({ ja: 2 })])).status).toBe(201);
    });

    it('DatasetVersionを削除すると、その分布も消える', async () => {
      const version = await datasetVersion();
      await recordedVersion(version, [versionItem({ ja: 1 })]);
      expect(await storedCount()).toBe(1);
      const deleted = await request(
        harness.app,
        `${fixture.basePath}/datasets/${version.datasetId}/versions/${version.versionId}`,
        { method: 'DELETE', cookie: fixture.editor.cookie },
      );
      expect(deleted.status).toBe(204);
      expect(await storedCount()).toBe(0);
    });

    it('DatasetVersionの合計と、keyの一覧', async () => {
      const first = await datasetVersion('First');
      const second = await datasetVersion('Second');
      for (const [version, hours] of [
        [first, { ja: 1, en: 2 }],
        [second, { en: 3, fr: 4 }],
      ] as const)
        await recordedVersion(version, [versionItem(hours)]);
      const datasetVersionIds = [first.versionId, second.versionId];
      const summed = await queried({ datasetVersionIds, key: 'language_hours', combine: 'sum' });
      expect(summed.groups[0]).toMatchObject({
        sourceIds: datasetVersionIds,
        content: {
          categories: [
            { label: 'ja', value: 1, sourceCount: 1 },
            { label: 'en', value: 5, sourceCount: 2 },
            { label: 'fr', value: 4, sourceCount: 1 },
          ],
        },
      });
      const none = await queried({ datasetVersionIds, key: 'language_hours', combine: 'none' });
      expect(none.sources.map((source) => [source.sourceId, source.step])).toEqual([
        [first.versionId, null],
        [second.versionId, null],
      ]);
      const summary = distributionKeyListSchema.parse(await entity(await keys({ datasetVersionIds }), 200));
      expect(summary.items).toEqual([
        { key: 'language_hours', kind: 'categorical', unit: 'hours', valueType: 'amount', sourceCount: 2, maxStep: null },
      ]);
      // stepとgroupByはRunだけ。
      for (const body of [
        { datasetVersionIds, key: 'language_hours', combine: 'none', step: 0 },
        { datasetVersionIds, key: 'language_hours', combine: 'sum', groupBy: { kind: 'experiment' } },
      ])
        expect(await errorCode(await postQuery(body))).toBe('invalid_request');
    });
  });

  describe('query', () => {
    it('合計は欠けたラベルを0として足し、平均は記録した対象だけで割り、sourceCountを返す', async () => {
      const second = await newRun('second');
      await recordedRun(run.id, [languageHours(0, { ja: 10, en: 30 })]);
      await recordedRun(second.id, [languageHours(0, { en: 10, fr: 4 })]);
      const runIds = [run.id, second.id];
      const summed = await queried({ runIds, key: 'language_hours', combine: 'sum' });
      expect(summed).toMatchObject({ kind: 'categorical', unit: 'hours', unitsDiffer: false, sources: [], excluded: [] });
      expect(summed.groups).toEqual([
        {
          groupKey: '(all)',
          label: '',
          sourceIds: runIds,
          content: {
            kind: 'categorical',
            valueType: 'amount',
            categories: [
              { label: 'ja', value: 10, sourceCount: 1 },
              { label: 'en', value: 40, sourceCount: 2 },
              { label: 'fr', value: 4, sourceCount: 1 },
            ],
          },
        },
      ]);
      const averaged = await queried({ runIds, key: 'language_hours', combine: 'mean' });
      expect(averaged.groups[0]!.content).toMatchObject({
        categories: [
          { label: 'ja', value: 10, sourceCount: 1 },
          { label: 'en', value: 20, sourceCount: 2 },
          { label: 'fr', value: 4, sourceCount: 1 },
        ],
      });
    });

    it('stepを省けば各Runの最新のstep、指定すればそのstep（無いRunはmissing）', async () => {
      const second = await newRun('second');
      await recordedRun(run.id, [languageHours(0, { ja: 1 }), languageHours(5, { ja: 5 })]);
      await recordedRun(second.id, [languageHours(2, { ja: 2 })]);
      const runIds = [run.id, second.id];
      const latest = await queried({ runIds, key: 'language_hours', combine: 'none' });
      expect(latest.sources.map((source) => [source.sourceId, source.step])).toEqual([
        [run.id, 5],
        [second.id, 2],
      ]);
      const atStep = await queried({ runIds, key: 'language_hours', combine: 'none', step: 0 });
      expect(atStep.sources.map((source) => source.sourceId)).toEqual([run.id]);
      expect(atStep.excluded).toEqual([{ sourceId: second.id, reason: 'missing' }]);
    });

    it('種類の違う対象はkind_mismatch、区間の違うヒストグラムはedges_mismatchとして外す', async () => {
      const second = await newRun('second');
      const third = await newRun('third');
      await recordedRun(run.id, [segmentSeconds(0, [0, 1, 2], [1, 2])]);
      await recordedRun(second.id, [segmentSeconds(0, [0, 1, 3], [5, 5])]);
      await recordedRun(third.id, [
        { key: 'segment_seconds', kind: 'categorical', step: 0, categories: [{ label: 'short', value: 1 }] },
      ]);
      const summed = await queried({
        runIds: [run.id, second.id, third.id],
        key: 'segment_seconds',
        combine: 'sum',
      });
      expect(summed.kind).toBe('histogram');
      expect(summed.groups[0]).toMatchObject({
        sourceIds: [run.id],
        content: { kind: 'histogram', edges: [0, 1, 2], values: [1, 2], sourceCount: 1 },
      });
      expect(summed.excluded).toEqual([
        { sourceId: second.id, reason: 'edges_mismatch' },
        { sourceId: third.id, reason: 'kind_mismatch' },
      ]);
      // 対象ごと（none）は区間を比べない。
      const none = await queried({ runIds: [run.id, second.id], key: 'segment_seconds', combine: 'none' });
      expect(none.sources).toHaveLength(2);
    });

    it('評価値は値の意味の違う対象を外し、合計は422 distribution_not_additive', async () => {
      const second = await newRun('second');
      await recordedRun(run.id, [languageHours(0, { ja: 0.1, en: 0.05 }, { key: 'error_rate', valueType: 'score', unit: null })]);
      await recordedRun(second.id, [languageHours(0, { ja: 3 }, { key: 'error_rate' })]);
      const runIds = [run.id, second.id];
      const summed = await postQuery({ runIds, key: 'error_rate', combine: 'sum' });
      expect(summed.status).toBe(422);
      expect(await errorCode(summed)).toBe('distribution_not_additive');
      const averaged = await queried({ runIds, key: 'error_rate', combine: 'mean' });
      expect(averaged.excluded).toEqual([{ sourceId: second.id, reason: 'value_type_mismatch' }]);
      expect(averaged.groups[0]!.content).toMatchObject({ valueType: 'score' });
    });

    it('groupByはmetrics/groupsと同じ規則でRunを分け、searchでも対象を選べる', async () => {
      const second = await newRun('second', { corpus: 'b' });
      const third = await newRun('third', { corpus: 'a' });
      const untagged = await newRun('untagged');
      for (const [target, hours] of [
        [run, { ja: 1 }],
        [second, { ja: 2 }],
        [third, { ja: 4 }],
        [untagged, { ja: 8 }],
      ] as const)
        await recordedRun(target.id, [languageHours(0, hours)]);
      await harness.database.query(`UPDATE runs SET tags=tags || '{"corpus":"a"}' WHERE id=$1`, [run.id]);
      const grouped = await queried({
        search: { experimentIds: [fixture.experiment.id] },
        key: 'language_hours',
        combine: 'sum',
        groupBy: { kind: 'tag', key: 'corpus' },
      });
      expect(
        grouped.groups.map((group) => [
          group.groupKey,
          group.sourceIds.length,
          (group.content as { categories: { value: number }[] }).categories[0]!.value,
        ]),
      ).toEqual([
        ['a', 2, 5],
        ['b', 1, 2],
        ['(none)', 1, 8],
      ]);
      expect(await errorCode(await postQuery({
        runIds: [run.id],
        key: 'language_hours',
        combine: 'none',
        groupBy: { kind: 'experiment' },
      }))).toBe('invalid_request');
      expect(await errorCode(await postQuery({ key: 'language_hours', combine: 'none' }))).toBe('invalid_request');
    });

    it('制御文字・NUL・対になっていないサロゲートを含むkeyは422 invalid_request', async () => {
      for (const key of ['a\u0000', 'k\ud800', 'line\nbreak'])
        expect(
          await errorCode(await postQuery({ runIds: [run.id], key, combine: 'none' })),
          JSON.stringify(key),
        ).toBe('invalid_request');
    });

    it('keyの一覧は種類ごとに1行で、単位は最新の記録のもの', async () => {
      const second = await newRun('second');
      await recordedRun(run.id, [
        languageHours(0, { ja: 1 }, { timestamp: '2026-03-01T00:00:00Z' }),
        languageHours(4, { ja: 1 }, { unit: 'minutes', timestamp: '2026-03-02T00:00:00Z' }),
      ]);
      await recordedRun(second.id, [
        { key: 'language_hours', kind: 'histogram', step: 9, edges: [0, 1], values: [1] },
      ]);
      const summary: DistributionKeyList = distributionKeyListSchema.parse(
        await entity(await keys({ runIds: [run.id, second.id] }), 200),
      );
      expect(summary.items).toEqual([
        { key: 'language_hours', kind: 'categorical', unit: 'minutes', valueType: 'amount', sourceCount: 1, maxStep: 4 },
        { key: 'language_hours', kind: 'histogram', unit: null, valueType: null, sourceCount: 1, maxStep: 9 },
      ]);
      expect(await errorCode(await keys({}))).toBe('invalid_request');
    });
  });

  describe('推移', () => {
    it('step順に返し、maxStepsを超えたら最初と最後を含めて間引く', async () => {
      await recordedRun(
        run.id,
        [0, 10, 20, 30, 40].map((step) => languageHours(step, { ja: step })),
      );
      const all: DistributionHistory = distributionHistorySchema.parse(
        await entity(await history('key=language_hours'), 200),
      );
      expect(all).toMatchObject({ kind: 'categorical', unit: 'hours', sampled: false, totalSteps: 5 });
      expect(all.points.map((point) => point.step)).toEqual([0, 10, 20, 30, 40]);
      const sampled = distributionHistorySchema.parse(
        await entity(await history('key=language_hours&maxSteps=3'), 200),
      );
      expect(sampled).toMatchObject({ sampled: true, totalSteps: 5 });
      expect(sampled.points.map((point) => point.step)).toEqual([0, 20, 40]);
      expect(await errorCode(await history('key=language_hours&maxSteps=1'))).toBe('invalid_request');
      expect(await errorCode(await history('key=language_hours&maxSteps=1001'))).toBe('invalid_request');
    });

    it('種類と単位は最新のstepの記録のもので、違う種類のstepは入れず、totalStepsにも数えない', async () => {
      await recordedRun(
        run.id,
        [0, 1, 2].map((step) => languageHours(step, { ja: step })),
      );
      await recordedRun(run.id, [segmentSeconds(3, [0, 1], [5], { key: 'language_hours' })]);
      const mixed = distributionHistorySchema.parse(await entity(await history('key=language_hours'), 200));
      expect(mixed).toMatchObject({ kind: 'histogram', unit: 'count', sampled: false, totalSteps: 1 });
      expect(mixed.points.map((point) => point.step)).toEqual([3]);
    });

    it('NULを含むkeyは422 invalid_request', async () => {
      expect(await errorCode(await history('key=a%00'))).toBe('invalid_request');
    });

    it('記録の無いkeyは空の推移', async () => {
      expect(distributionHistorySchema.parse(await entity(await history('key=missing'), 200))).toEqual({
        key: 'missing',
        kind: null,
        unit: null,
        points: [],
        sampled: false,
        totalSteps: 0,
      });
    });
  });
});
