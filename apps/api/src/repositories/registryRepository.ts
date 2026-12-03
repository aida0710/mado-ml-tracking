import type { CodeVersion, DatasetVersion, ModelVersion, Run } from '@mmt/contracts';
import { first, rows, type Connection } from '../db/database.js';
import { conflict, notFound } from '../domain/errors.js';
import { datasetVersionParentIdsColumn } from './datasetVersionParentRepository.js';
import { modelTrainingSourceRunIdColumn } from './modelTrainingSourceRepository.js';
import { runColumns } from './runListProjection.js';

// models.next_versionは番号のカウンタ（modelVersionNumbering.ts）。ModelはこれをnextVersionとして
// 見せ、バージョンのフォームが、番号を指定しないバージョンに何番が付くかを示せるようにする。
export const modelColumns =
  'id,project_id,name,family,description,next_version::text AS next_version,created_at';
export const modelSelect = `SELECT m.id,m.project_id,m.name,m.family,m.description,m.created_at,
  m.next_version::text AS next_version,
  (SELECT version FROM model_versions v WHERE v.model_id=m.id ORDER BY created_at DESC,id DESC LIMIT 1) AS latest_version,
  (SELECT COALESCE(jsonb_object_agg(alias,version_id::text),'{}'::jsonb) FROM model_aliases WHERE model_id=m.id) AS aliases FROM models m`;
export const codeSelect = `SELECT c.*, (SELECT version FROM code_versions v WHERE v.code_id=c.id ORDER BY created_at DESC,id DESC LIMIT 1) AS latest_version FROM codes c`;
export const datasetSelect = `SELECT d.*, (SELECT version FROM dataset_versions v WHERE v.dataset_id=d.id ORDER BY created_at DESC,id DESC LIMIT 1) AS latest_version FROM datasets d`;
export const modelVersionSelect =
  `SELECT v.*,m.family,${modelTrainingSourceRunIdColumn} FROM model_versions v JOIN models m ON m.id=v.model_id`;
export const datasetVersionSelect =
  `SELECT v.*,d.name,d.namespace,${datasetVersionParentIdsColumn},
   COALESCE(v.source_run_id,(SELECT source_id FROM lineage_relation_additions
     WHERE project_id=v.project_id AND target_id=v.id AND relation='output')) AS source_run_id
   FROM dataset_versions v JOIN datasets d ON d.id=v.dataset_id`;

type ReferenceTable =
  | 'experiments'
  | 'runs'
  | 'models'
  | 'codes'
  | 'datasets'
  | 'model_versions'
  | 'code_versions'
  | 'dataset_versions'
  | 'artifacts';

// 参照先が見つからないときの文で使う、表の行の呼び名。
const REFERENCE_RESOURCE_NAMES: Record<ReferenceTable, string> = {
  experiments: 'experiment',
  runs: 'run',
  models: 'model',
  codes: 'code',
  datasets: 'dataset',
  model_versions: 'model version',
  code_versions: 'code version',
  dataset_versions: 'dataset version',
  artifacts: 'artifact',
};

export async function lockActiveExperiment(
  connection: Connection,
  reference: { projectId: string; id: string },
): Promise<void> {
  const experiment = await first<{ lifecycleStage: string }>(
    connection,
    'SELECT lifecycle_stage FROM experiments WHERE project_id=$1 AND id=$2 FOR SHARE',
    [reference.projectId, reference.id],
  );
  if (!experiment) notFound('experiment');
  if (experiment.lifecycleStage !== 'active') conflict('a deleted experiment cannot be changed or run');
}

/**
 * 保存しているIDを返す。URLでどう書かれていても、これはUUIDの小文字の形なので、IDから保存用の
 * 文字列（パスの前置き）を組み立てる呼び出し側が、保存済みのものと一致させられる。
 */
export async function assertProjectReference(
  connection: Connection,
  reference: { table: ReferenceTable; projectId: string; id: string },
): Promise<string> {
  const entity = await first<{ id: string }>(
    connection,
    `SELECT id FROM ${reference.table} WHERE id=$1 AND project_id=$2`,
    [reference.id, reference.projectId],
  );
  if (!entity) notFound(REFERENCE_RESOURCE_NAMES[reference.table]);
  return entity.id;
}

export async function assertProjectReferences(
  connection: Connection,
  reference: { table: ReferenceTable; projectId: string; ids: string[] },
): Promise<void> {
  if (!reference.ids.length) return;
  const entities = await rows<{ id: string }>(
    connection,
    `SELECT id FROM ${reference.table} WHERE project_id=$1 AND id=ANY($2::uuid[])`,
    [reference.projectId, reference.ids],
  );
  if (new Set(entities.map((entity) => entity.id)).size !== new Set(reference.ids).size)
    notFound(REFERENCE_RESOURCE_NAMES[reference.table]);
}

export async function findCodeVersion(
  connection: Connection,
  reference: { projectId: string; id: string },
): Promise<CodeVersion> {
  const version = await first<CodeVersion>(
    connection,
    'SELECT * FROM code_versions WHERE project_id=$1 AND id=$2',
    [reference.projectId, reference.id],
  );
  if (!version) notFound('code version');
  return version;
}

export async function findModelVersion(
  connection: Connection,
  reference: { projectId: string; id: string },
): Promise<ModelVersion> {
  const version = await first<ModelVersion>(
    connection,
    `${modelVersionSelect} WHERE v.project_id=$1 AND v.id=$2`,
    [reference.projectId, reference.id],
  );
  if (!version) notFound('model version');
  return version;
}

export async function findDatasetVersions(
  connection: Connection,
  reference: { projectId: string; ids: string[] },
): Promise<DatasetVersion[]> {
  const versions = await rows<DatasetVersion>(
    connection,
    `${datasetVersionSelect} WHERE v.project_id=$1 AND v.id=ANY($2::uuid[])`,
    [reference.projectId, reference.ids],
  );
  if (versions.length !== new Set(reference.ids).size) notFound('dataset version');
  const versionsById = new Map(versions.map((version) => [version.id, version]));
  return reference.ids.map((id) => versionsById.get(id)!);
}

export async function findRun(
  connection: Connection,
  reference: { projectId: string; id: string; lock?: boolean },
): Promise<Run> {
  const run = await first<Run>(
    connection,
    `SELECT ${runColumns} FROM runs WHERE project_id=$1 AND id=$2 ${reference.lock ? 'FOR UPDATE' : ''}`,
    [reference.projectId, reference.id],
  );
  if (!run) notFound('run');
  return run;
}

/**
 * バージョンがURLのDatasetとProjectにあることを確かめ、無ければ404。`lock`なら、DatasetVersionの
 * 削除（Dataset、次にバージョン）と同じ順にロックする。削除とは入れ違わず、同じバージョンへの
 * 書き込みは1つずつ進む。
 */
export async function assertDatasetVersionInDataset(
  connection: Connection,
  location: { projectId: string; datasetId: string; versionId: string; lock: boolean },
): Promise<void> {
  const { projectId, datasetId, versionId, lock } = location;
  const dataset = await first(
    connection,
    `SELECT id FROM datasets WHERE project_id=$1 AND id=$2 ${lock ? 'FOR SHARE' : ''}`,
    [projectId, datasetId],
  );
  // FOR NO KEY UPDATEは、バージョンを外部キーで参照する行の追加（FOR KEY SHARE）を止めない。
  const version =
    dataset &&
    (await first(
      connection,
      `SELECT id FROM dataset_versions WHERE project_id=$1 AND dataset_id=$2 AND id=$3
      ${lock ? 'FOR NO KEY UPDATE' : ''}`,
      [projectId, datasetId, versionId],
    ));
  if (!version) notFound('dataset version');
}
