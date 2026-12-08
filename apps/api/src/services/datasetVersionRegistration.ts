import { randomUUID } from 'node:crypto';
import type { Dataset, DatasetReferenceFileInput, DatasetVersion, JsonObject } from '@mmt/contracts';
import { MAX_DATASET_VERSION_FILES } from '@mmt/contracts';
import { first, type Connection } from '../db/database.js';
import { datasetManifestDigest } from '../domain/datasetManifestDigest.js';
import type { DatasetVersionStatisticsInput } from '../domain/datasetVersionStatisticsValidation.js';
import { DomainError, notFound } from '../domain/errors.js';
import { findRun } from '../repositories/registryRepository.js';
import { requireProject } from './accessService.js';
import { lockDatasetsOfVersions } from './datasetVersionReferences.js';
import type { ModelVersionRegistrationActor } from './modelVersionRegistration.js';

// データセットバージョンを登録するのは、モデルバージョンと同じ2種類のactorと、principalの権限を
// 先に確かめた呼び出し元（データセットバージョンの作成API、OpenLineageの受け口）。
export type DatasetVersionRegistrationActor =
  | ModelVersionRegistrationActor
  | { type: 'callerAuthorized' };

/** 'artifacts'のバージョンの1ファイル。Artifactのsizeとsha256は調べ済み。 */
export interface DatasetManifestFile {
  path: string;
  artifactId: string;
  size: number;
  sha256: string;
}

interface DatasetVersionRegistrationBase {
  projectId: string;
  datasetId: string;
  // 省略したときは、データセットの整数のバージョンの次の整数になる。
  version?: string;
  schema: JsonObject;
  metadata: JsonObject;
  sourceRunId?: string | null;
  parentDatasetVersionIds: string[];
  actor: DatasetVersionRegistrationActor;
  /**
   * 送り手が記録した数。一覧を持たない参照のバージョンはそのまま保存し、一覧を持つバージョンの
   * fileCountとtotalSizeは一覧から計算した値と一致する必要がある。
   */
  statistics?: DatasetVersionStatisticsInput;
}

/**
 * ほかの場所に置いたデータ。クライアントが送ったuriとdigestをそのまま持つ。`files`を渡したときは
 * 中のファイルの一覧も持ち、digestはその一覧から計算したmanifestのdigestと一致する必要がある。
 */
interface ReferenceContentRegistration {
  uri: string;
  digest: string;
  /** 確かめ済みの、mado S3 Data Catalogのストレージ接続のID。 */
  dataCatalogStorageConnectionId?: string | null;
  files?: DatasetReferenceFileInput[];
  content?: undefined;
}

/**
 * バージョンの中身はこれらのArtifact。サーバーがuriを`mmt-dataset://<versionId>`にし、manifestの
 * digestを計算する。クライアントがdigestを送ったなら、それと一致する必要がある。
 */
interface ArtifactContentRegistration {
  content: { files: DatasetManifestFile[] };
  digest?: string;
  uri?: undefined;
  dataCatalogStorageConnectionId?: undefined;
}

export type DatasetVersionRegistration = DatasetVersionRegistrationBase &
  (ReferenceContentRegistration | ArtifactContentRegistration);

// API自身が解決する（GET .../versions/:v/files）。W5のworkerはここを通してファイルを取る。
const DATASET_VERSION_URI_SCHEME = 'mmt-dataset://';

// 整数でないバージョン（"2026-10"、"v1"）はそのまま残し、番号付けに加わらない。
// 18桁ならbigintに収まる。
const INTEGER_VERSION_PATTERN = '^[1-9][0-9]{0,17}$';

/**
 * 呼び出し元のトランザクションの中で、変更できないDatasetVersionと、中身がArtifactならその
 * ファイル一覧を挿入し、元のRunの出力に並べる。
 */
export async function registerDatasetVersion(
  connection: Connection,
  registration: DatasetVersionRegistration,
): Promise<DatasetVersion> {
  const { projectId, actor } = registration;
  if (actor.type === 'principal')
    await requireProject(connection, actor.principal, {
      projectId,
      role: 'editor',
      scope: 'registry:write',
    });
  const dataset = await first<Dataset>(
    connection,
    'SELECT * FROM datasets WHERE id=$1 AND project_id=$2',
    [registration.datasetId, projectId],
  );
  if (!dataset) notFound('dataset');
  // 親はこのトランザクションより長く残る必要がある（バージョンの削除は待つか、既に1つ消していて
  // こちらが404を返す）。バージョンの名前を省いたものはDatasetの整数のバージョンの次の番号になり、
  // そのDatasetを独占する必要がある。親と同じidの順でロックする。名前を指定したバージョンには
  // 自分のロックは要らない。別のバージョンを削除しても、それには触れない。
  await lockDatasetsOfVersions(connection, {
    projectId,
    versionIds: registration.parentDatasetVersionIds,
    numberingDatasetId: registration.version ? undefined : dataset.id,
  });
  const sourceRun = registration.sourceRunId
    ? await findRun(connection, {
        projectId,
        id: registration.sourceRunId,
        lock: true,
      })
    : null;
  if (actor.type === 'runCreator') {
    if (!sourceRun)
      throw new DomainError({
        status: 422,
        code: 'source_run_required',
        message: 'sourceRunId is required to register as the creator of the run',
      });
    await requireRunCreatorRegistryAccess(connection, {
      projectId,
      userId: sourceRun.createdBy,
    });
  }
  const stored = describeStoredContent(registration);
  const version = registration.version ?? (await nextDatasetVersion(connection, dataset.id));
  const inserted = (await first<Omit<DatasetVersion, 'name' | 'namespace'>>(
    connection,
    `INSERT INTO dataset_versions(id,dataset_id,project_id,version,uri,digest,schema,metadata,source_run_id,parent_dataset_version_ids,content_kind,file_count,total_size,duration_seconds,data_catalog_storage_connection_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [
      stored.id,
      dataset.id,
      projectId,
      version,
      stored.uri,
      stored.digest,
      JSON.stringify(registration.schema),
      JSON.stringify(registration.metadata),
      sourceRun?.id ?? null,
      registration.parentDatasetVersionIds,
      stored.contentKind,
      stored.fileCount,
      stored.totalSize,
      registration.statistics?.durationSeconds ?? null,
      registration.dataCatalogStorageConnectionId ?? null,
    ],
  ))!;
  if (registration.content)
    await insertDatasetVersionFiles(connection, {
      projectId,
      datasetVersionId: inserted.id,
      files: registration.content.files,
    });
  else if (registration.files)
    await insertReferenceFiles(connection, {
      projectId,
      datasetVersionId: inserted.id,
      files: registration.files,
    });
  if (sourceRun)
    await connection.query(
      'UPDATE runs SET output_dataset_version_ids=array_append(output_dataset_version_ids,$2::uuid) WHERE id=$1',
      [sourceRun.id, inserted.id],
    );
  return { ...inserted, name: dataset.name, namespace: dataset.namespace };
}

interface StoredDatasetContent {
  id: string;
  uri: string;
  digest: string;
  contentKind: DatasetVersion['contentKind'];
  fileCount: number | null;
  totalSize: number | null;
}

function describeStoredContent(registration: DatasetVersionRegistration): StoredDatasetContent {
  // 変更できない行はINSERTの時点で自分のuriを持つ必要があるので、idをここで決める。
  const id = randomUUID();
  const { statistics } = registration;
  if (!registration.content) {
    const { files } = registration;
    if (!files)
      return {
        id,
        uri: registration.uri,
        digest: registration.digest,
        contentKind: 'reference',
        fileCount: statistics?.fileCount ?? null,
        totalSize: statistics?.totalSize ?? null,
      };
    assertReferenceFileList(files, registration.digest);
    return {
      id,
      uri: registration.uri,
      digest: registration.digest,
      contentKind: 'reference',
      ...countsOfFileList(files, statistics),
    };
  }
  const { files } = registration.content;
  const digest = datasetManifestDigest(files);
  if (registration.digest !== undefined && registration.digest !== digest)
    throw new DomainError({
      status: 422,
      code: 'dataset_digest_mismatch',
      message: `the digest does not match the value computed from the file list (${digest})`,
      details: { expectedDigest: digest },
    });
  return {
    id,
    uri: `${DATASET_VERSION_URI_SCHEME}${id}`,
    digest,
    contentKind: 'artifacts',
    ...countsOfFileList(files, statistics),
  };
}

/**
 * 一覧を持つバージョンのファイル数と合計バイト数。一覧から計算し、送り手も数を送ったなら、
 * それが計算した値と同じかを確かめる（送り手の数え方の誤りを、記録する前に見つける）。
 */
function countsOfFileList(
  files: readonly { size: number }[],
  statistics: DatasetVersionStatisticsInput | undefined,
): { fileCount: number; totalSize: number } {
  const computed = {
    fileCount: files.length,
    totalSize: files.reduce((total, file) => total + file.size, 0),
  };
  for (const key of ['fileCount', 'totalSize'] as const) {
    const recorded = statistics?.[key];
    if (recorded !== undefined && recorded !== computed[key])
      throw new DomainError({
        status: 422,
        code: 'dataset_counts_mismatch',
        message: `${key} does not match the value computed from the file list (expected ${computed[key]}, got ${recorded})`,
        details: { field: key, expected: computed[key] },
      });
  }
  return computed;
}

// 配列を引数に渡す1つの文で、MAX_DATASET_VERSION_FILES行まで挿入する。
async function insertDatasetVersionFiles(
  connection: Connection,
  manifest: { projectId: string; datasetVersionId: string; files: DatasetManifestFile[] },
): Promise<void> {
  const { files } = manifest;
  await connection.query(
    `INSERT INTO dataset_version_files(dataset_version_id,project_id,path,artifact_id,size,sha256)
    SELECT $1,$2,file.path,file.artifact_id,file.size,file.sha256
    FROM unnest($3::text[],$4::uuid[],$5::bigint[],$6::text[]) AS file(path,artifact_id,size,sha256)`,
    [
      manifest.datasetVersionId,
      manifest.projectId,
      files.map((file) => file.path),
      files.map((file) => file.artifactId),
      files.map((file) => file.size),
      files.map((file) => file.sha256),
    ],
  );
}

/**
 * 参照のバージョンのファイルの一覧を確かめる。パスは一意で、digestは一覧から計算したものと同じ
 * （置き場所のuriは入らないので、別の場所への写しも同じdigestになる）。
 */
function assertReferenceFileList(files: readonly DatasetReferenceFileInput[], digest: string): void {
  if (files.length > MAX_DATASET_VERSION_FILES)
    throw new DomainError({
      status: 422,
      code: 'dataset_too_many_files',
      message: `a dataset version can have at most ${MAX_DATASET_VERSION_FILES} files`,
      details: { limit: MAX_DATASET_VERSION_FILES },
    });
  const paths = new Set<string>();
  for (const file of files) {
    if (paths.has(file.path))
      throw new DomainError({
        status: 422,
        code: 'dataset_file_path_duplicate',
        message: `the file list has ${file.path} more than once`,
        details: { path: file.path },
      });
    paths.add(file.path);
  }
  const computed = datasetManifestDigest(files);
  if (computed !== digest)
    throw new DomainError({
      status: 422,
      code: 'dataset_digest_mismatch',
      message: `the digest does not match the value computed from the file list (${computed})`,
      details: { expectedDigest: computed },
    });
}

// 配列を引数に渡す1つの文で、MAX_DATASET_VERSION_FILES行まで挿入する。
async function insertReferenceFiles(
  connection: Connection,
  manifest: { projectId: string; datasetVersionId: string; files: DatasetReferenceFileInput[] },
): Promise<void> {
  const { files } = manifest;
  await connection.query(
    `INSERT INTO dataset_version_reference_files(dataset_version_id,project_id,path,size,sha256,uri)
    SELECT $1,$2,file.path,file.size,file.sha256,file.uri
    FROM unnest($3::text[],$4::bigint[],$5::text[],$6::text[]) AS file(path,size,sha256,uri)`,
    [
      manifest.datasetVersionId,
      manifest.projectId,
      files.map((file) => file.path),
      files.map((file) => file.size),
      files.map((file) => file.sha256),
      files.map((file) => file.uri ?? null),
    ],
  );
}

// 呼び出し元がデータセットの行をFOR UPDATEで持っているので、同時の登録は別々の番号を取る。
async function nextDatasetVersion(connection: Connection, datasetId: string): Promise<string> {
  const next = (await first<{ version: string }>(
    connection,
    `SELECT (COALESCE(MAX(version::bigint),0)+1)::text AS version FROM dataset_versions
    WHERE dataset_id=$1 AND version ~ '${INTEGER_VERSION_PATTERN}'`,
    [datasetId],
  ))!;
  return next.version;
}

// modelVersionRegistration.tsと同じ規則。システムのactorは、実際に効いている権限（直接付与、
// group binding、公開設定）でeditorかadminのroleを持つ必要があり、全体管理者がsessionでだけ
// 持つアクセスは引き継がない。
async function requireRunCreatorRegistryAccess(
  connection: Connection,
  member: { projectId: string; userId: string },
): Promise<void> {
  const membership = await first(
    connection,
    "SELECT 1 FROM effective_project_roles WHERE project_id=$1 AND user_id=$2 AND role IN ('editor','admin')",
    [member.projectId, member.userId],
  );
  if (!membership)
    throw new DomainError({
      status: 403,
      code: 'project_forbidden',
      message: 'the creator of the run does not have edit permission in the project',
    });
}
