import { workerInfo } from './workerFixtures.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Dataset, ModelVersion, Run, RunStatus } from '@mmt/contracts';
import type { Principal } from '../src/auth/principal.js';
import { jobCreateSchema } from '../src/domain/validation.js';
import { JobService } from '../src/services/jobService.js';
import {
  RunCompletionService,
  type RunCompletionHandler,
} from '../src/services/runCompletionService.js';
import { RunResumeService } from '../src/services/runResumeService.js';
import { RunService } from '../src/services/runService.js';
import { RunOutputDeclarationService } from '../src/services/runOutputDeclarationService.js';
import { WorkerService } from '../src/services/workerService.js';
import { createHarness, entity, request, testDatabaseUrl, type Harness } from './harness.js';
import { executionFixture, referenceDigest } from './fixtures.js';

interface RecordedCompletion {
  runId: string;
  previousStatus: RunStatus;
  status: RunStatus;
}

function recordingHandler(): RunCompletionHandler & {
  calls: RecordedCompletion[];
} {
  const calls: RecordedCompletion[] = [];
  return {
    name: 'recording',
    calls,
    async handle(_connection, { previousStatus, run }) {
      calls.push({ runId: run.id, previousStatus, status: run.status });
    },
  };
}

describe.skipIf(!testDatabaseUrl)('Run終端handlerの共通入口（独立PostgreSQL）', () => {
  let harness: Harness;
  beforeAll(async () => {
    harness = await createHarness();
  });
  beforeEach(async () => {
    await harness.reset();
  });
  afterAll(async () => {
    await harness?.close();
  });

  // アプリケーションが組み込む終了時のハンドラとは別に、テストは自前のハンドラで
  // サービスを組み立てる。
  function servicesWith(handlers: RunCompletionHandler[]) {
    const { database, config } = harness;
    const runCompletion = new RunCompletionService(handlers);
    const runs = new RunService(database, runCompletion);
    const jobs = new JobService({ database, runs, config, runCompletion });
    const worker = new WorkerService({
      database,
      jobs,
      config,
      runCompletion,
      outputDeclarations: new RunOutputDeclarationService(harness.services.registry),
    });
    const resumes = new RunResumeService(database, runCompletion);
    return { runs, jobs, worker, resumes };
  }

  async function sessionPrincipal(cookie: string): Promise<Principal> {
    const session = cookie.slice(cookie.indexOf('=') + 1);
    return (await harness.services.auth.authenticate({ session }))!;
  }

  async function setup() {
    const fixture = await executionFixture(harness);
    const editor = await sessionPrincipal(fixture.editor.cookie);
    const worker = (await harness.services.auth.authenticate({
      bearer: fixture.workerToken,
    }))!;
    return { ...fixture, editorPrincipal: editor, workerPrincipal: worker };
  }

  it('worker completeでhandlerを1回だけ呼び、同じleaseの再送では呼ばず、claimのrunningでも呼ばない', async () => {
    const fixture = await setup();
    const handler = recordingHandler();
    const services = servicesWith([handler]);
    const run = await fixture.newRun();
    const job = await services.jobs.create(
      fixture.editorPrincipal,
      fixture.project.id,
      jobCreateSchema.parse({
        runId: run.id,
        targetId: fixture.target.id,
        gpuIds: ['0'],
      }),
    );
    const claimed = await services.worker.claim(fixture.workerPrincipal, {
      workerInfo,
      workerId: 'worker-one',
    });
    expect(claimed?.job.id).toBe(job.id);
    expect(handler.calls).toEqual([]);

    const completion = {
      leaseId: claimed!.job.leaseId!,
      status: 'finished' as const,
      exitCode: 0,
    };
    await services.worker.complete(fixture.workerPrincipal, job.id, completion);
    await services.worker.complete(fixture.workerPrincipal, job.id, completion);

    expect(handler.calls).toEqual([
      { runId: run.id, previousStatus: 'running', status: 'finished' },
    ]);
  });

  it('queued Jobのcancelでhandlerを1回呼ぶ', async () => {
    const fixture = await setup();
    const handler = recordingHandler();
    const services = servicesWith([handler]);
    const run = await fixture.newRun();
    const job = await services.jobs.create(
      fixture.editorPrincipal,
      fixture.project.id,
      jobCreateSchema.parse({ runId: run.id, targetId: fixture.target.id }),
    );
    await services.jobs.cancel(fixture.editorPrincipal, fixture.project.id, job.id);
    await services.jobs.cancel(fixture.editorPrincipal, fixture.project.id, job.id);

    expect(handler.calls).toEqual([
      { runId: run.id, previousStatus: 'queued', status: 'canceled' },
    ]);
  });

  it('native PATCHはfinishedへの変化でだけhandlerを呼び、runningへの変化では呼ばない', async () => {
    const fixture = await setup();
    const handler = recordingHandler();
    const services = servicesWith([handler]);
    const run = await fixture.newRun();
    for (const status of ['running', 'finished', 'finished'] as const)
      await services.runs.patch(fixture.editorPrincipal, fixture.project.id, {
        runId: run.id,
        input: { status },
      });

    expect(handler.calls).toEqual([
      { runId: run.id, previousStatus: 'running', status: 'finished' },
    ]);
  });

  it('終端にしたあとのDatasetVersionの出力の登録では、handlerを呼ばない', async () => {
    const fixture = await setup();
    const handler = recordingHandler();
    const services = servicesWith([handler]);
    const run = await fixture.newRun();
    for (const status of ['running', 'finished'] as const)
      await services.runs.patch(fixture.editorPrincipal, fixture.project.id, {
        runId: run.id,
        input: { status },
      });
    expect(handler.calls).toEqual([
      { runId: run.id, previousStatus: 'running', status: 'finished' },
    ]);

    const dataset = await entity<Dataset>(
      await request(harness.app, `${fixture.basePath}/datasets`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { namespace: 'local', name: 'Late outputs' },
      }),
    );
    await entity(
      await request(harness.app, `${fixture.basePath}/datasets/${dataset.id}/versions`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: {
          version: 'v1',
          uri: 's3://fixture/out',
          digest: referenceDigest('out'),
          sourceRunId: run.id,
        },
      }),
    );

    expect(handler.calls).toHaveLength(1);
  });

  it('終端から再開したRunをもう一度終端にすると、handlerを再び呼ぶ', async () => {
    const fixture = await setup();
    const handler = recordingHandler();
    const services = servicesWith([handler]);
    const run = await fixture.newRun();
    const patchStatus = (status: 'running' | 'finished') =>
      services.runs.patch(fixture.editorPrincipal, fixture.project.id, {
        runId: run.id,
        input: { status },
      });
    await patchStatus('running');
    await patchStatus('finished');
    const resumed = await services.resumes.resume(fixture.editorPrincipal, {
      projectId: fixture.project.id,
      runId: run.id,
    });
    expect(resumed.resumed).toBe(true);
    await patchStatus('finished');

    expect(handler.calls).toEqual([
      { runId: run.id, previousStatus: 'running', status: 'finished' },
      { runId: run.id, previousStatus: 'running', status: 'finished' },
    ]);
  });

  it('handlerが例外を出してもRunとJobは終端で確定し、GPU予約を解放して後続handlerを呼ぶ', async () => {
    const fixture = await setup();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const failing: RunCompletionHandler = {
      name: 'failing',
      async handle(connection, { run }) {
        await connection.query("UPDATE runs SET name='written by failing handler' WHERE id=$1", [
          run.id,
        ]);
        throw new Error('handler bug');
      },
    };
    const following = recordingHandler();
    const services = servicesWith([failing, following]);
    const run = await fixture.newRun('Original name');
    const job = await services.jobs.create(
      fixture.editorPrincipal,
      fixture.project.id,
      jobCreateSchema.parse({
        runId: run.id,
        targetId: fixture.target.id,
        gpuIds: ['0'],
      }),
    );
    const claimed = await services.worker.claim(fixture.workerPrincipal, {
      workerInfo,
      workerId: 'worker-one',
    });
    try {
      const completed = await services.worker.complete(fixture.workerPrincipal, job.id, {
        leaseId: claimed!.job.leaseId!,
        status: 'failed',
        exitCode: 1,
      });
      expect(completed.status).toBe('failed');
      const stored = await harness.database.query<{
        status: string;
        name: string;
      }>('SELECT status,name FROM runs WHERE id=$1', [run.id]);
      expect(stored.rows[0]).toEqual({
        status: 'failed',
        name: 'Original name',
      });
      expect((await harness.database.query('SELECT job_id FROM gpu_reservations')).rows).toEqual(
        [],
      );
      expect(following.calls).toEqual([
        { runId: run.id, previousStatus: 'running', status: 'failed' },
      ]);
      expect(JSON.parse(consoleError.mock.calls[0]![0] as string)).toEqual({
        event: 'run_completion_handler_failed',
        handler: 'failing',
        runId: run.id,
        message: 'handler bug',
      });
    } finally {
      consoleError.mockRestore();
    }
  });

  function outputModelRecorder(): RunCompletionHandler & { outputs: string[][] } {
    const outputs: string[][] = [];
    return {
      name: 'output-models',
      outputs,
      async handle(_connection, { run }) {
        outputs.push(run.outputModelVersionIds);
      },
    };
  }

  it('作成・PATCHの応答と終端handlerに渡るRunは出力モデルバージョンを持つ', async () => {
    const fixture = await setup();
    const handler = outputModelRecorder();
    const services = servicesWith([handler]);
    const run = await fixture.newRun('Training', 'training');
    expect(run.outputModelVersionIds).toEqual([]);
    const version = await entity<ModelVersion>(
      await request(harness.app, `${fixture.basePath}/models/${fixture.model.id}/versions`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { sourceRunId: run.id },
      }),
    );
    const running = await services.runs.patch(fixture.editorPrincipal, fixture.project.id, {
      runId: run.id,
      input: { status: 'running' },
    });
    expect(running.outputModelVersionIds).toEqual([version.id]);
    const finished = await entity<Run>(
      await request(harness.app, `${fixture.basePath}/runs/${run.id}`, {
        method: 'PATCH',
        cookie: fixture.editor.cookie,
        body: { status: 'finished' },
      }),
      200,
    );
    expect(finished.outputModelVersionIds).toEqual([version.id]);
    await services.runs.patch(fixture.editorPrincipal, fixture.project.id, {
      runId: run.id,
      input: { tags: { note: 'after' } },
    });
    expect(handler.outputs).toEqual([]);

    const second = await fixture.newRun('Training 2', 'training');
    const secondVersion = await entity<ModelVersion>(
      await request(harness.app, `${fixture.basePath}/models/${fixture.model.id}/versions`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { sourceRunId: second.id },
      }),
    );
    await services.runs.patch(fixture.editorPrincipal, fixture.project.id, {
      runId: second.id,
      input: { status: 'finished' },
    });
    expect(handler.outputs).toEqual([[secondVersion.id]]);
  });

  it('出力モデルバージョンの登録中にPATCHで終端にすると、登録の確定を待ってからバージョン入りで終端になる', async () => {
    const fixture = await setup();
    const handler = outputModelRecorder();
    const services = servicesWith([handler]);
    const runId = (await fixture.newRun('Training', 'training')).id;
    await services.runs.patch(fixture.editorPrincipal, fixture.project.id, {
      runId,
      input: { status: 'running' },
    });
    const registration = await harness.database.connect();
    try {
      await registration.query('BEGIN');
      const version = await harness.services.registry.registerModelVersion(registration, {
        projectId: fixture.project.id,
        modelId: fixture.model.id,
        sourceRunId: runId,
        parentVersionIds: [],
        metadata: {},
        actor: { type: 'principal', principal: fixture.editorPrincipal },
      });
      const registrationPid = (
        await registration.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')
      ).rows[0]!.pid;
      let isFinished = false;
      const finishing = services.runs
        .patch(fixture.editorPrincipal, fixture.project.id, { runId, input: { status: 'finished' } })
        .finally(() => {
          isFinished = true;
        });
      await vi.waitFor(async () => {
        const blocked = await harness.database.query<{ count: number }>(
          'SELECT count(*)::int AS count FROM pg_stat_activity WHERE $1=ANY(pg_blocking_pids(pid))',
          [registrationPid],
        );
        expect(blocked.rows[0]!.count).toBe(1);
      });
      expect(isFinished).toBe(false);
      await registration.query('COMMIT');
      await finishing;
      expect(handler.outputs).toEqual([[version.id]]);
    } finally {
      await registration.query('ROLLBACK').catch(() => undefined);
      registration.release();
    }
  });
});
