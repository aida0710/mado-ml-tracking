import type {
  JsonObject,
  RunCheckpoint,
  RunCheckpointManifest,
  RunCheckpointSource,
  RunKind,
  RunResumeCheckpointRecord,
} from '@mmt/contracts';
import { first, rows, type Connection } from '../db/database.js';
import { notFound } from '../domain/errors.js';

/** checkpointが確かめる形の保存済みArtifact。pathはRunのArtifactのパス。 */
export interface SavedArtifact {
  id: string;
  runId: string | null;
  path: string;
  size: number;
  sha256: string;
}

// bigintのstepと合計したサイズは、JSONの数値になるようfloat8で読む。
const checkpointSelect = `SELECT c.id,c.project_id,c.run_id,c.step::float8 AS step,c.source,c.artifact_ids,
  c.manifest,c.metadata,c.retained,c.created_at,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('id',a.id,'path',a.path,'size',a.size,'sha256',a.sha256)
    ORDER BY a.path COLLATE "C") FROM artifacts a WHERE a.id=ANY(c.artifact_ids) AND a.project_id=c.project_id),
    '[]'::jsonb) AS artifacts,
  (SELECT COALESCE(sum(a.size),0)::float8 FROM artifacts a
    WHERE a.id=ANY(c.artifact_ids) AND a.project_id=c.project_id) AS total_size
  FROM run_checkpoints c`;

export async function listRunCheckpoints(
  connection: Connection,
  query: { projectId: string; runId: string; includeHidden: boolean },
): Promise<RunCheckpoint[]> {
  return rows<RunCheckpoint>(
    connection,
    `${checkpointSelect} WHERE c.project_id=$1 AND c.run_id=$2 AND ($3 OR c.retained)
    ORDER BY c.step DESC`,
    [query.projectId, query.runId, query.includeHidden],
  );
}

export async function findCheckpoint(
  connection: Connection,
  reference: { projectId: string; id: string },
): Promise<RunCheckpoint> {
  const found = await first<RunCheckpoint>(
    connection,
    `${checkpointSelect} WHERE c.project_id=$1 AND c.id=$2`,
    [reference.projectId, reference.id],
  );
  if (!found) notFound('checkpoint');
  return found;
}

/** 隠したかどうかによらず最大のstep。隠すのは一覧から外すだけで、ファイルは使えるまま。 */
export async function findLatestCheckpointId(
  connection: Connection,
  reference: { projectId: string; runId: string },
): Promise<string | null> {
  const found = await first<{ id: string }>(
    connection,
    'SELECT id FROM run_checkpoints WHERE project_id=$1 AND run_id=$2 ORDER BY step DESC LIMIT 1',
    [reference.projectId, reference.runId],
  );
  return found?.id ?? null;
}

export async function checkpointStepExists(
  connection: Connection,
  reference: { runId: string; step: number },
): Promise<boolean> {
  return !!(await first(connection, 'SELECT 1 FROM run_checkpoints WHERE run_id=$1 AND step=$2', [
    reference.runId,
    reference.step,
  ]));
}

export async function insertCheckpoint(
  connection: Connection,
  checkpoint: {
    projectId: string;
    runId: string;
    step: number;
    source: RunCheckpointSource;
    artifactIds: string[];
    manifest: RunCheckpointManifest;
    metadata: JsonObject;
  },
): Promise<string> {
  const inserted = await first<{ id: string }>(
    connection,
    `INSERT INTO run_checkpoints(project_id,run_id,step,source,artifact_ids,manifest,metadata)
    VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [
      checkpoint.projectId,
      checkpoint.runId,
      checkpoint.step,
      checkpoint.source,
      checkpoint.artifactIds,
      JSON.stringify(checkpoint.manifest),
      JSON.stringify(checkpoint.metadata),
    ],
  );
  return inserted!.id;
}

/** Runのcheckpointのうち、stepの大きい順にkeepCount個より後ろのものをすべて隠す。 */
export async function hideCheckpointsBeyond(
  connection: Connection,
  retention: { runId: string; keepCount: number },
): Promise<void> {
  await connection.query(
    `UPDATE run_checkpoints SET retained=false WHERE run_id=$1 AND retained AND id NOT IN (
      SELECT id FROM run_checkpoints WHERE run_id=$1 ORDER BY step DESC LIMIT $2)`,
    [retention.runId, retention.keepCount],
  );
}

/** Projectの保存済みArtifact。Artifactの行は中身を保存した後にしかできない。 */
export async function findSavedArtifacts(
  connection: Connection,
  reference: { projectId: string; ids: readonly string[] },
): Promise<SavedArtifact[]> {
  return rows<SavedArtifact>(
    connection,
    `SELECT id,run_id,path,size,sha256 FROM artifacts
    WHERE project_id=$1 AND id=ANY($2::uuid[]) AND deleted_at IS NULL`,
    [reference.projectId, reference.ids],
  );
}

/** 再開で比べる事実。Runの種類と、そのCodeVersionが属するCode。 */
export async function findRunCodeLineage(
  connection: Connection,
  reference: { projectId: string; runId: string },
): Promise<{ kind: RunKind; codeId: string | null }> {
  const found = await first<{ kind: RunKind; codeId: string | null }>(
    connection,
    `SELECT r.kind,c.code_id FROM runs r
    LEFT JOIN code_versions c ON c.id=r.code_version_id AND c.project_id=r.project_id
    WHERE r.project_id=$1 AND r.id=$2`,
    [reference.projectId, reference.runId],
  );
  if (!found) notFound('run');
  return found;
}

export async function pinRunResumeCheckpoint(
  connection: Connection,
  pin: {
    runId: string;
    checkpointId: string;
    resume: RunResumeCheckpointRecord;
    parentRunId: string;
  },
): Promise<void> {
  await connection.query(
    `UPDATE runs SET resume_checkpoint_id=$2,environment=jsonb_set(environment,'{resume}',$3::jsonb),
    parent_run_id=COALESCE(parent_run_id,$4) WHERE id=$1`,
    [pin.runId, pin.checkpointId, JSON.stringify(pin.resume), pin.parentRunId],
  );
}
