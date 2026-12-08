import type {
  DatasetFileNameMatch,
  DatasetVersionLocationMatch,
  LineageNode,
  ProjectDatasetShare,
} from '@mmt/contracts';
import { first, rows, type Connection } from '../db/database.js';

// Projectのデータセットの共有と、共有をまたぐ来歴で読み書きするもの。

/** `$1`のProjectが探せるバージョンのProject。そのProjectと、そこへ共有しているProject。 */
function searchableProjectCondition(projectIdColumn: string): string {
  return `(${projectIdColumn}=$1 OR ${projectIdColumn} IN (
    SELECT project_id FROM project_dataset_shares WHERE shared_with_project_id=$1))`;
}

const shareColumns = `s.project_id,p.name AS project_name,s.shared_with_project_id,
  t.name AS shared_with_project_name,s.created_by,s.created_at`;

/** そのProjectが共有した先（sharedWith）と、共有された元（sharedFrom）。 */
export async function listProjectDatasetShares(
  connection: Connection,
  projectId: string,
): Promise<{ sharedWith: ProjectDatasetShare[]; sharedFrom: ProjectDatasetShare[] }> {
  const shares = await rows<ProjectDatasetShare>(
    connection,
    `SELECT ${shareColumns} FROM project_dataset_shares s
    JOIN projects p ON p.id=s.project_id JOIN projects t ON t.id=s.shared_with_project_id
    WHERE s.project_id=$1 OR s.shared_with_project_id=$1
    ORDER BY s.created_at,s.project_id,s.shared_with_project_id`,
    [projectId],
  );
  return {
    sharedWith: shares.filter((share) => share.projectId === projectId),
    sharedFrom: shares.filter((share) => share.sharedWithProjectId === projectId),
  };
}

/**
 * 共有の追加・削除と、共有をまたぐ親の追加を直列にする。共有と親の向きでできるProjectの
 * グラフに循環を作らないことを、この順で確かめるため。
 */
export async function lockProjectDatasetShares(connection: Connection): Promise<void> {
  await connection.query(
    "SELECT pg_advisory_xact_lock(hashtextextended('project-dataset-shares:'||current_schema(),0))",
  );
}

/**
 * データの流れる向き（共有元→共有先、親のProject→子のProject）をたどって、fromからtoへ
 * 届くか。今の共有に加えて、共有をやめたあとも残る親の記録も辺にする。
 */
export async function isProjectDataDownstream(
  connection: Connection,
  path: { from: string; to: string },
): Promise<boolean> {
  const reached = await first<{ exists: boolean }>(
    connection,
    `WITH RECURSIVE project_edges(source,target) AS (
      SELECT project_id,shared_with_project_id FROM project_dataset_shares
      UNION SELECT parent_project_id,project_id FROM dataset_version_parent_additions
        WHERE parent_project_id<>project_id
    ), downstream(id) AS (
      SELECT target FROM project_edges WHERE source=$1
      UNION SELECT edge.target FROM project_edges edge JOIN downstream ON edge.source=downstream.id
    ) SELECT EXISTS(SELECT 1 FROM downstream WHERE id=$2)`,
    [path.from, path.to],
  );
  return reached!.exists;
}

/** projectIdへ共有しているProjectのバージョンのうち、idsに入るものと、そのProject。 */
export async function findSharedDatasetVersionProjects(
  connection: Connection,
  reference: { projectId: string; ids: string[] },
): Promise<Map<string, string>> {
  const found = await rows<{ id: string; projectId: string }>(
    connection,
    `SELECT v.id,v.project_id FROM dataset_versions v
    JOIN project_dataset_shares s ON s.project_id=v.project_id AND s.shared_with_project_id=$1
    WHERE v.id=ANY($2::uuid[])`,
    [reference.projectId, reference.ids],
  );
  return new Map(found.map((version) => [version.id, version.projectId]));
}

/**
 * ファイルの名前（パスの最後の段）が一致する、参照のバージョンのファイル。そのProjectと、
 * そのProjectへ共有しているProjectから探す。limitより1件多く返し、呼び出し側が切る。
 */
export async function findDatasetFilesByName(
  connection: Connection,
  lookup: { projectId: string; fileNames: string[]; limit: number },
): Promise<DatasetFileNameMatch[]> {
  return rows<DatasetFileNameMatch>(
    connection,
    `SELECT f.file_name,f.path,f.uri,v.project_id,v.dataset_id,d.namespace AS dataset_namespace,
      d.name AS dataset_name,v.id AS dataset_version_id,v.version
    FROM dataset_version_reference_files f
    JOIN dataset_versions v ON v.id=f.dataset_version_id
    JOIN datasets d ON d.id=v.dataset_id
    WHERE f.file_name=ANY($2::text[]) AND ${searchableProjectCondition('f.project_id')}
    ORDER BY f.file_name,v.project_id,d.namespace,d.name,v.version,f.path
    LIMIT $3`,
    [lookup.projectId, lookup.fileNames, lookup.limit + 1],
  );
}

/**
 * 置き場所（uri）を含む参照のバージョン。uriが同じものと、`/`で終わるuriの下に置き場所が
 * あるもの。文字列のまま比べ、スキームなどをそろえない（LIKEにしないのは、uriの`%`と`_`を
 * 文字として比べるため）。そのProjectと、そのProjectへ共有しているProjectから探す。
 * limitより1件多く返し、呼び出し側が切る。
 */
export async function findDatasetVersionsByLocation(
  connection: Connection,
  lookup: { projectId: string; uri: string; limit: number },
): Promise<DatasetVersionLocationMatch[]> {
  return rows<DatasetVersionLocationMatch>(
    connection,
    `SELECT v.project_id,p.name AS project_name,v.dataset_id,d.namespace AS dataset_namespace,
      d.name AS dataset_name,v.id AS dataset_version_id,v.version,v.uri,v.created_at
    FROM dataset_versions v
    JOIN datasets d ON d.id=v.dataset_id
    JOIN projects p ON p.id=v.project_id
    WHERE v.content_kind='reference' AND ${searchableProjectCondition('v.project_id')}
      AND (v.uri=$2 OR (right(v.uri,1)='/' AND starts_with($2,v.uri)))
      AND NOT EXISTS (SELECT 1 FROM dataset_version_reference_files f WHERE f.dataset_version_id=v.id)
    ORDER BY length(v.uri) DESC,v.created_at DESC,v.id
    LIMIT $3`,
    [lookup.projectId, lookup.uri, lookup.limit + 1],
  );
}

/**
 * そのProjectのバージョンが親にした、別のProjectのバージョン。来歴の画面に、どのProjectの
 * ものかを付けて出す。共有をやめたあとも、親にした記録とともに出る。
 */
export async function listOtherProjectParentNodes(
  connection: Connection,
  projectId: string,
): Promise<LineageNode[]> {
  const parents = await rows<{
    id: string;
    name: string;
    version: string;
    projectId: string;
    projectName: string;
  }>(
    connection,
    `SELECT DISTINCT v.id,d.name,v.version,v.project_id,p.name AS project_name
    FROM dataset_version_parent_additions a
    JOIN dataset_versions v ON v.id=a.parent_dataset_version_id AND v.project_id=a.parent_project_id
    JOIN datasets d ON d.id=v.dataset_id JOIN projects p ON p.id=v.project_id
    WHERE a.project_id=$1 AND a.parent_project_id<>$1
    ORDER BY v.id`,
    [projectId],
  );
  return parents.map((parent) => ({
    id: parent.id,
    kind: 'datasetVersion',
    label: `${parent.name} ${parent.version}`,
    projectId: parent.projectId,
    projectName: parent.projectName,
  }));
}
