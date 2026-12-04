import type { Run, RunCheckpoint } from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import { first, transaction, type Connection, type Database } from '../db/database.js';
import {
  assertCheckpointRunKind,
  type RunCheckpointCreateInput,
} from '../domain/checkpointValidation.js';
import { DomainError, notFound } from '../domain/errors.js';
import {
  checkpointStepExists,
  findCheckpoint,
  findSavedArtifacts,
  hideCheckpointsBeyond,
  insertCheckpoint,
  listRunCheckpoints,
} from '../repositories/checkpointRepository.js';
import { findRun } from '../repositories/registryRepository.js';
import { requireProject } from './accessService.js';
import { notifyListener } from './eventListeners.js';
import { assertRunRecordsWritable } from './runService.js';

type RunReference = { projectId: string; runId: string };

/**
 * POST /runs/:r/checkpointsで保存されたcheckpointの通知を受ける（triggerがcheckpoint_savedの
 * フック）。
 */
export interface CheckpointListener {
  readonly name: string;
  onCheckpointSaved(
    connection: Connection,
    saved: { checkpoint: RunCheckpoint; run: Run },
  ): Promise<void>;
}

export class CheckpointService {
  constructor(
    private readonly database: Database,
    private readonly retention: { keepCount: number },
    // 参照で持つ。app.tsがフックを作り終えてから足す。
    private readonly listeners: readonly CheckpointListener[] = [],
  ) {}

  async list(
    principal: Principal,
    query: RunReference & { includeHidden: boolean },
  ): Promise<RunCheckpoint[]> {
    await requireProject(this.database, principal, {
      projectId: query.projectId,
      role: 'viewer',
      scope: 'read',
    });
    await findRun(this.database, { projectId: query.projectId, id: query.runId });
    return listRunCheckpoints(this.database, query);
  }

  async create(
    principal: Principal,
    reference: RunReference,
    input: RunCheckpointCreateInput,
  ): Promise<RunCheckpoint> {
    return transaction(this.database, async (connection) => {
      await requireCheckpointWriter(connection, principal, reference);
      const run = await findRun(connection, {
        projectId: reference.projectId,
        id: reference.runId,
        lock: true,
      });
      assertCheckpointRunKind(run.kind);
      await assertRunRecordsWritable(connection, run);
      const [artifact] = await findSavedArtifacts(connection, {
        projectId: reference.projectId,
        ids: [input.artifactId],
      });
      if (!artifact) notFound('artifact');
      if (artifact.runId !== run.id)
        throw new DomainError({
          status: 422,
          code: 'checkpoint_artifact_run',
          message: 'a checkpoint must use an artifact stored in the same run',
        });
      if (await checkpointStepExists(connection, { runId: run.id, step: input.step }))
        throw new DomainError({
          status: 409,
          code: 'checkpoint_exists',
          message: 'a checkpoint for this step is already registered',
        });
      const id = await insertCheckpoint(connection, {
        projectId: reference.projectId,
        runId: run.id,
        step: input.step,
        source: 'native',
        artifactIds: [artifact.id],
        manifest: {
          files: input.manifest.files,
          includesOptimizer: input.manifest.includesOptimizer,
          framework: input.manifest.framework ?? null,
        },
        metadata: input.metadata,
      });
      await hideCheckpointsBeyond(connection, {
        runId: run.id,
        keepCount: this.retention.keepCount,
      });
      const checkpoint = await findCheckpoint(connection, { projectId: reference.projectId, id });
      for (const listener of this.listeners)
        await notifyListener(connection, {
          listener: listener.name,
          subjectId: checkpoint.id,
          notify: () => listener.onCheckpointSaved(connection, { checkpoint, run }),
        });
      return checkpoint;
    });
  }
}

/**
 * ユーザーにはeditorとしてのruns:writeが要る。Jobの中のコードはJob tokenでここに来るが、Job tokenの
 * ガードが既に自分のRunだけに絞っている。worker tokenは、今持っているJobのRunに登録してよい。
 */
async function requireCheckpointWriter(
  connection: Connection,
  principal: Principal,
  reference: RunReference,
): Promise<void> {
  const token = principal.token;
  if (
    principal.method === 'token' &&
    token?.projectId === reference.projectId &&
    token.scopes.includes('worker:execute') &&
    !token.scopes.includes('runs:write')
  ) {
    await requireProject(connection, principal, {
      projectId: reference.projectId,
      role: 'editor',
      scope: 'worker:execute',
    });
    const heldJob = await first(
      connection,
      `SELECT id FROM jobs WHERE project_id=$1 AND run_id=$2 AND worker_token_id=$3
      AND status IN ('claimed','running')`,
      [reference.projectId, reference.runId, token.id],
    );
    if (!heldJob)
      throw new DomainError({
        status: 403,
        code: 'checkpoint_forbidden',
        message: 'a worker token can register checkpoints only on the run of a running job',
      });
    return;
  }
  await requireProject(connection, principal, {
    projectId: reference.projectId,
    role: 'editor',
    scope: 'runs:write',
  });
}
