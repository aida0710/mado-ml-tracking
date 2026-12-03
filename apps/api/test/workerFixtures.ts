import type { Job, WorkerJob } from '@mmt/contracts';
import type { z } from 'zod';
import type { workerInfoSchema } from '../src/domain/validation.js';
import { entity, request, type Harness } from './harness.js';

export const workerInfo: z.infer<typeof workerInfoSchema> = {
  version: '0.3.0',
  hostname: 'test-worker',
  parallelJobs: 1,
  sshFiles: { keyPaths: [], knownHostsPaths: [] },
  capabilities: [],
};

/** Jobを動かすのに要るexecutionFixtureの部分。 */
interface JobExecutionFixture {
  basePath: string;
  editor: { cookie: string };
  target: { id: string };
  workerToken: string;
}

/**
 * RunのJobを登録し、workerとしてclaimする。Job token（`jobToken`）はこの応答で一度だけ返る。
 * ほかにqueuedのJobが無い前提で、claimしたJobがこのRunのものになる。
 */
export async function claimJobOfRun(
  harness: Harness,
  fixture: JobExecutionFixture,
  claim: { runId: string; workerId: string },
): Promise<WorkerJob> {
  await entity<Job>(
    await request(harness.app, `${fixture.basePath}/jobs`, {
      method: 'POST',
      cookie: fixture.editor.cookie,
      body: { runId: claim.runId, targetId: fixture.target.id },
    }),
  );
  return (
    await entity<{ item: WorkerJob }>(
      await request(harness.app, '/api/worker/claim', {
        method: 'POST',
        token: fixture.workerToken,
        body: { workerInfo, workerId: claim.workerId },
      }),
      200,
    )
  ).item;
}

/** claimしたJobをfinishedで終える。そのRunはJobの終わったRunになる。 */
export async function finishClaimedJob(
  harness: Harness,
  fixture: JobExecutionFixture,
  workerJob: WorkerJob,
): Promise<void> {
  await entity(
    await request(harness.app, `/api/worker/jobs/${workerJob.job.id}/complete`, {
      method: 'POST',
      token: fixture.workerToken,
      body: { leaseId: workerJob.job.leaseId, status: 'finished', exitCode: 0 },
    }),
    200,
  );
}
