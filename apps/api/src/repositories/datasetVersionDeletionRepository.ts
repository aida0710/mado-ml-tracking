import { first, type Connection } from '../db/database.js';
import type { DatasetVersionReferenceCounts } from '../domain/datasetVersionUsage.js';

// DatasetVersionの削除で読み書きするもの（DatasetVersionDeletionService）。

/**
 * そのバージョンを参照しているものの種類ごとの数。子のバージョンは、データセットを共有した先の
 * Projectで親にしたものも数える。それ以外はそのProjectの中に限る。
 */
export async function countDatasetVersionReferences(
  connection: Connection,
  version: { projectId: string; id: string },
): Promise<DatasetVersionReferenceCounts> {
  return (await first<DatasetVersionReferenceCounts>(
    connection,
    `SELECT
      ((SELECT count(*)::int FROM runs WHERE project_id=$1 AND $2::uuid=ANY(input_dataset_version_ids))
        + (SELECT count(*)::int FROM training_data_stages WHERE project_id=$1 AND $2::uuid=ANY(input_dataset_version_ids))) AS run_input,
      (SELECT count(*)::int FROM runs WHERE project_id=$1 AND $2::uuid=ANY(output_dataset_version_ids)) AS run_output,
      ((SELECT count(*)::int FROM dataset_versions WHERE project_id=$1 AND $2::uuid=ANY(parent_dataset_version_ids))
        + (SELECT count(*)::int FROM dataset_version_parent_additions WHERE parent_project_id=$1 AND parent_dataset_version_id=$2)) AS child_version,
      (SELECT count(*)::int FROM dataset_version_parent_additions WHERE project_id=$1 AND dataset_version_id=$2) AS parent_addition,
      (SELECT count(*)::int FROM experiment_tasks WHERE project_id=$1 AND $2::uuid=ANY(input_dataset_version_ids)) AS task,
      (SELECT count(*)::int FROM model_automation_rules WHERE project_id=$1 AND $2::uuid=ANY(input_dataset_version_ids)) AS automation_rule,
      (SELECT count(*)::int FROM hooks WHERE project_id=$1 AND template->'inputDatasetVersionIds' ? $2::text) AS hook,
      (SELECT count(*)::int FROM jobs WHERE project_id=$1 AND dataset_partition_version_id=$2) AS job_partition,
      (SELECT count(*)::int FROM run_output_declarations WHERE project_id=$1 AND dataset_version_id=$2) AS output_declaration,
      ((SELECT count(*)::int FROM mlflow_datasets WHERE project_id=$1 AND dataset_version_id=$2)
        + (SELECT count(*)::int FROM mlflow_run_dataset_inputs WHERE project_id=$1 AND dataset_version_id=$2)) AS mlflow_dataset,
      (SELECT count(*)::int FROM workflow_version_inputs WHERE project_id=$1 AND dataset_version_id=$2) AS workflow_version,
      (SELECT count(*)::int FROM lineage_relation_additions WHERE project_id=$1 AND (source_id=$2 OR target_id=$2)) AS lineage_relation`,
    [version.projectId, version.id],
  ))!;
}

/**
 * バージョンと、そのファイル一覧・分布を消す。分布はバージョンの中身の説明なので一緒に消える。
 * 何も参照していないことは呼び出し側が確かめ済み。
 */
export async function deleteDatasetVersionWithFilesAndDistributions(
  connection: Connection,
  version: { projectId: string; id: string },
): Promise<void> {
  for (const table of ['dataset_version_files', 'dataset_version_reference_files', 'distributions'])
    // 表の名前はこの関数の定数で、リクエストの入力ではない。
    await connection.query(`DELETE FROM ${table} WHERE project_id=$1 AND dataset_version_id=$2`, [
      version.projectId,
      version.id,
    ]);
  await connection.query('DELETE FROM dataset_versions WHERE project_id=$1 AND id=$2', [
    version.projectId,
    version.id,
  ]);
}
