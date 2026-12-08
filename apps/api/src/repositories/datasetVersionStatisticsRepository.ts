import { first, type Connection } from '../db/database.js';
import type { DatasetVersionStatistics } from '../domain/datasetVersionStatisticsChange.js';

/** 記録した数を直すバージョン。 */
export interface DatasetVersionStatisticsTarget extends DatasetVersionStatistics {
  id: string;
  projectId: string;
  datasetId: string;
  /**
   * 'artifacts'か、dataset_version_reference_filesに行のある参照のバージョン。数は一覧から決まる。
   * migration 083のトリガー（reject_listed_dataset_version_count_update）と同じ判定。
   */
  hasFileList: boolean;
}

const statisticsTargetColumns = `v.id,v.project_id,v.dataset_id,v.file_count,v.total_size,v.duration_seconds,
  (v.content_kind='artifacts' OR EXISTS(
    SELECT 1 FROM dataset_version_reference_files f WHERE f.dataset_version_id=v.id)) AS has_file_list`;

/**
 * バージョンの記録した数を、行をロックして読む。同時に届いた要求が、互いの読んだ値をもとに
 * 書き合わないようにする（同じ値の2つ目の要求は、何も変えない更新にならずに済む）。
 */
export function lockDatasetVersionStatistics(
  connection: Connection,
  location: { projectId: string; datasetId: string; versionId: string },
): Promise<DatasetVersionStatisticsTarget | undefined> {
  return first<DatasetVersionStatisticsTarget>(
    connection,
    `SELECT ${statisticsTargetColumns} FROM dataset_versions v
    WHERE v.project_id=$1 AND v.dataset_id=$2 AND v.id=$3 FOR NO KEY UPDATE OF v`,
    [location.projectId, location.datasetId, location.versionId],
  );
}

export async function updateDatasetVersionStatistics(
  connection: Connection,
  update: { id: string; statistics: DatasetVersionStatistics },
): Promise<void> {
  const { statistics } = update;
  await connection.query(
    'UPDATE dataset_versions SET file_count=$2,total_size=$3,duration_seconds=$4 WHERE id=$1',
    [update.id, statistics.fileCount, statistics.totalSize, statistics.durationSeconds],
  );
}
