import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import type {
  ArtifactBackend,
  ArtifactUpload,
  ArtifactUploadCreate,
  ArtifactUploadDetail,
  ArtifactUploadListItem,
  ArtifactUploadPart,
  ArtifactUploadStatus,
} from '@mmt/contracts';
import {
  ArtifactPartMismatchError,
  ArtifactUploadNotFoundError,
  MULTIPART_MAX_PART_BYTES,
  MULTIPART_MAX_PART_COUNT,
  MULTIPART_MIN_PART_BYTES,
  type ArtifactMultipartStore,
  type ArtifactStores,
} from '@mmt/platform';
import type { Principal } from '../auth/principal.js';
import { first, rows, transaction, type Connection, type Database } from '../db/database.js';
import { resolveArtifactMimeType } from '../domain/artifactMimeType.js';
import { DomainError } from '../domain/errors.js';
import {
  artifactUploadColumns,
  expectedPartBytes,
  findArtifactUpload,
  listArtifactUploadParts,
  publicArtifactUpload,
  receivedBytesColumn,
  runLifecycleStage,
  type ArtifactUploadRecord,
} from '../repositories/artifactUploadRepository.js';
import { requireProject } from './accessService.js';
import { assertArtifactPath, projectArtifactBackend } from './artifactRegistration.js';
import { artifactTooLargeError } from './artifactSizeLimit.js';
import type { ArtifactLimits } from './artifactService.js';

// 200GiBのArtifactでも10000 partの上限に余裕を持って収まる大きさで、遅い回線で失敗したpartを
// 1つ送り直しても数分でなく数秒で済む小ささ。
export const DEFAULT_UPLOAD_PART_BYTES = 16 * 1024 * 1024;
// 採用した決定（2026-10-08）: 終わっていないセッションはpartを7日間残す。
export const UPLOAD_SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

const PERMISSION = { role: 'editor', scope: 'artifacts:write' } as const;

/** セッションを開くときに書く列。 */
interface SessionFields {
  path: string;
  runId: string | null;
  mimeType: string;
  expectedSize: number;
  expectedSha256: string | null;
  partSize: number;
  partCount: number;
}

export class ArtifactUploadService {
  constructor(
    private readonly database: Database,
    private readonly stores: ArtifactStores,
    private readonly limits: ArtifactLimits,
  ) {}

  async create(
    principal: Principal,
    projectId: string,
    input: ArtifactUploadCreate,
  ): Promise<ArtifactUpload> {
    await requireProject(this.database, principal, { projectId, ...PERMISSION });
    assertArtifactPath(input.path);
    if (input.expectedSize > this.limits.maxBytes)
      throw artifactTooLargeError(this.limits.maxBytes);
    const partSize = input.partSize ?? DEFAULT_UPLOAD_PART_BYTES;
    if (partSize < MULTIPART_MIN_PART_BYTES || partSize > MULTIPART_MAX_PART_BYTES)
      throw new DomainError({
        status: 422,
        code: 'invalid_part_size',
        message: `partSize must be ${MULTIPART_MIN_PART_BYTES} to ${MULTIPART_MAX_PART_BYTES} bytes`,
        details: { minBytes: MULTIPART_MIN_PART_BYTES, maxBytes: MULTIPART_MAX_PART_BYTES },
      });
    const partCount = Math.ceil(input.expectedSize / partSize);
    if (partCount > MULTIPART_MAX_PART_COUNT)
      throw new DomainError({
        status: 422,
        code: 'too_many_parts',
        message: `the number of parts exceeds the limit of ${MULTIPART_MAX_PART_COUNT}; use a larger partSize`,
        details: { limit: MULTIPART_MAX_PART_COUNT },
      });
    if (input.runId) await assertRunAcceptsArtifacts(this.database, projectId, input.runId);
    const upload = await this.openSession(principal, projectId, {
      path: input.path,
      runId: input.runId ?? null,
      mimeType: resolveArtifactMimeType({ path: input.path, declaredMimeType: input.mimeType }),
      expectedSize: input.expectedSize,
      expectedSha256: input.expectedSha256 ?? null,
      partSize,
      partCount,
    });
    return publicArtifactUpload(upload);
  }

  private async openSession(
    principal: Principal,
    projectId: string,
    fields: SessionFields,
  ): Promise<ArtifactUploadRecord> {
    const backend = await projectArtifactBackend(this.database, projectId, this.stores);
    const multipart = this.multipartStore(backend);
    const id = randomUUID();
    const credential = uploadCredential(principal);
    // 完了時に登録するArtifactはこのidを使い回すので、キーは1回でのアップロードと同じ形になる。
    const storageKey = `${projectId}/${id}/content`;
    const { backendUploadId } = await multipart.createMultipart({
      key: storageKey,
      mimeType: fields.mimeType,
    });
    try {
      return (await first<ArtifactUploadRecord>(
        this.database,
        `INSERT INTO artifact_uploads(id,project_id,run_id,path,backend,storage_key,mime_type,
          expected_size,expected_sha256,part_size,part_count,backend_upload_id,created_by_user_id,
          created_by_token_id,created_by_job_token_id,expires_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,now()+make_interval(secs=>$16))
        RETURNING ${artifactUploadColumns}`,
        [
          id,
          projectId,
          fields.runId,
          fields.path,
          backend,
          storageKey,
          fields.mimeType,
          fields.expectedSize,
          fields.expectedSha256,
          fields.partSize,
          fields.partCount,
          backendUploadId,
          principal.user.id,
          credential.apiTokenId,
          credential.jobTokenId,
          UPLOAD_SESSION_LIFETIME_MS / 1000,
        ],
      ))!;
    } catch (error) {
      await multipart.abortMultipart({ key: storageKey, backendUploadId }).catch(() => undefined);
      throw error;
    }
  }

  /** 呼び出し元自身のセッションだけを返す。別の利用者やtokenのpartからは再開できない。 */
  async listOwn(
    principal: Principal,
    projectId: string,
    filter: { status?: ArtifactUploadStatus },
  ): Promise<ArtifactUploadListItem[]> {
    await requireProject(this.database, principal, { projectId, ...PERMISSION });
    const credential = uploadCredential(principal);
    const uploads = await rows<ArtifactUploadRecord & { receivedBytes: number }>(
      this.database,
      `SELECT ${artifactUploadColumns},${receivedBytesColumn} FROM artifact_uploads
      WHERE project_id=$1 AND created_by_user_id=$2 AND created_by_token_id IS NOT DISTINCT FROM $3
      AND created_by_job_token_id IS NOT DISTINCT FROM $4
      AND ($5::text IS NULL OR status=$5) ORDER BY created_at DESC,id DESC`,
      [
        projectId,
        principal.user.id,
        credential.apiTokenId,
        credential.jobTokenId,
        filter.status ?? null,
      ],
    );
    return uploads.map((upload) => ({
      ...publicArtifactUpload(upload),
      receivedBytes: upload.receivedBytes,
    }));
  }

  async get(
    principal: Principal,
    projectId: string,
    uploadId: string,
  ): Promise<ArtifactUploadDetail> {
    const upload = await loadOwnUpload(this.database, principal, { projectId, id: uploadId });
    const parts = await listArtifactUploadParts(this.database, upload.id);
    return {
      ...publicArtifactUpload(upload),
      receivedParts: parts.map(({ etag: _etag, ...part }) => part),
    };
  }

  /** partを1つ保存する。同じpart番号をもう一度送ると、前のバイト列を置き換える。 */
  async putPart(
    principal: Principal,
    projectId: string,
    part: {
      uploadId: string;
      partNumber: number;
      /** リクエストのContent-Length。S3は本文より先にこれを必要とするので必須。 */
      declaredBytes?: number;
      sha256?: string;
      body: Readable;
    },
  ): Promise<ArtifactUploadPart> {
    const upload = await loadOwnUpload(this.database, principal, {
      projectId,
      id: part.uploadId,
    });
    assertAcceptsParts(upload);
    assertPartNumber(upload, part.partNumber);
    const size = expectedPartBytes(upload, part.partNumber);
    if (part.declaredBytes !== size)
      throw new DomainError({
        status: 422,
        code: 'part_size_mismatch',
        message: `Content-Length of part ${part.partNumber} must be ${size} bytes`,
        details: { partNumber: part.partNumber, expectedBytes: size },
      });
    return this.storePart(upload, { ...part, size });
  }

  private async storePart(
    upload: ArtifactUploadRecord,
    part: { partNumber: number; size: number; sha256?: string; body: Readable },
  ): Promise<ArtifactUploadPart> {
    const { size } = part;
    try {
      const stored = await this.multipartStore(upload.backend).putPart({
        key: upload.storageKey,
        backendUploadId: upload.backendUploadId,
        partNumber: part.partNumber,
        body: part.body,
        size,
        sha256: part.sha256,
      });
      return await transaction(this.database, async (connection) => {
        const current = await first<{ status: ArtifactUploadStatus }>(
          connection,
          'SELECT status FROM artifact_uploads WHERE id=$1 FOR SHARE',
          [upload.id],
        );
        if (current?.status !== 'open') throw uploadNotOpenError();
        return (await first<ArtifactUploadPart>(
          connection,
          `INSERT INTO artifact_upload_parts(upload_id,part_number,size,sha256,etag)
          VALUES($1,$2,$3,$4,$5) ON CONFLICT(upload_id,part_number)
          DO UPDATE SET size=EXCLUDED.size,sha256=EXCLUDED.sha256,etag=EXCLUDED.etag,received_at=now()
          RETURNING part_number,size,sha256,received_at`,
          [upload.id, part.partNumber, stored.size, stored.sha256, stored.etag],
        ))!;
      });
    } catch (error) {
      part.body.destroy();
      // S3はダイジェストが分かる前にpartを置き換えるので、記録したpartが保存されたバイト列と
      // もう一致しないかもしれない。記録を消して、クライアントにこのpartを送り直させる。
      await this.database.query(
        `DELETE FROM artifact_upload_parts WHERE upload_id=$1 AND part_number=$2
        AND EXISTS (SELECT 1 FROM artifact_uploads WHERE id=$1 AND status='open')`,
        [upload.id, part.partNumber],
      );
      throw partFailure(error);
    }
  }

  /** すべて受け取ったセッションをverifyingにする。Artifactはfinalizerが登録する。 */
  async complete(
    principal: Principal,
    projectId: string,
    uploadId: string,
  ): Promise<ArtifactUpload> {
    return transaction(this.database, async (connection) => {
      const upload = await loadOwnUpload(connection, principal, {
        projectId,
        id: uploadId,
        lock: true,
      });
      // 再試行されたcomplete（応答が失われたあとなど）には、今の状態を返す。
      if (upload.status === 'verifying' || upload.status === 'completed')
        return publicArtifactUpload(upload);
      assertAcceptsParts(upload);
      if (upload.runId) await assertRunAcceptsArtifacts(connection, projectId, upload.runId);
      const received = await first<{ count: number }>(
        connection,
        'SELECT count(*)::int AS count FROM artifact_upload_parts WHERE upload_id=$1',
        [upload.id],
      );
      const missing = upload.partCount - received!.count;
      if (missing > 0)
        throw new DomainError({
          status: 409,
          code: 'upload_incomplete',
          message: `${missing} parts have not been received`,
          details: { missingParts: missing },
        });
      return publicArtifactUpload(
        (await first<ArtifactUploadRecord>(
          connection,
          `UPDATE artifact_uploads SET status='verifying',updated_at=now() WHERE id=$1
          RETURNING ${artifactUploadColumns}`,
          [upload.id],
        ))!,
      );
    });
  }

  async abort(principal: Principal, projectId: string, uploadId: string): Promise<ArtifactUpload> {
    const aborted = await transaction(this.database, async (connection) => {
      const upload = await loadOwnUpload(connection, principal, {
        projectId,
        id: uploadId,
        lock: true,
      });
      if (upload.status === 'aborted' || upload.status === 'expired') return upload;
      if (upload.status !== 'open') throw uploadNotOpenError();
      return (await first<ArtifactUploadRecord>(
        connection,
        `UPDATE artifact_uploads SET status='aborted',updated_at=now() WHERE id=$1
        RETURNING ${artifactUploadColumns}`,
        [upload.id],
      ))!;
    });
    try {
      await this.stores.multipart(aborted.backend)?.abortMultipart({
        key: aborted.storageKey,
        backendUploadId: aborted.backendUploadId,
      });
    } catch {
      // 参照されない保存先のアップロードはあとでsweeperが中止する。セッションは既に閉じている。
      console.error(
        JSON.stringify({ event: 'artifact_upload_abort_failed', uploadId: aborted.id, projectId }),
      );
    }
    return publicArtifactUpload(aborted);
  }

  private multipartStore(backend: ArtifactBackend): ArtifactMultipartStore {
    const multipart = this.stores.multipart(backend);
    if (!multipart)
      throw new DomainError({
        status: 422,
        code: 'multipart_unsupported',
        message: 'this artifact storage does not support resumable uploads',
      });
    return multipart;
  }
}

/** セッションが属するtoken。Job tokenのidはapi_tokensではなくjob_tokensを指す。 */
function uploadCredential(principal: Principal): {
  apiTokenId: string | null;
  jobTokenId: string | null;
} {
  const token = principal.token;
  if (!token) return { apiTokenId: null, jobTokenId: null };
  return token.job
    ? { apiTokenId: null, jobTokenId: token.id }
    : { apiTokenId: token.id, jobTokenId: null };
}

/**
 * 使えるのは、作った利用者が同じ認証情報（session、API token、Job token）を使うときだけ。
 */
async function loadOwnUpload(
  connection: Connection,
  principal: Principal,
  reference: { projectId: string; id: string; lock?: boolean },
): Promise<ArtifactUploadRecord> {
  await requireProject(connection, principal, { projectId: reference.projectId, ...PERMISSION });
  const upload = await findArtifactUpload(connection, reference);
  const credential = uploadCredential(principal);
  if (
    upload.createdByUserId !== principal.user.id ||
    upload.createdByTokenId !== credential.apiTokenId ||
    upload.createdByJobTokenId !== credential.jobTokenId
  )
    throw new DomainError({
      status: 403,
      code: 'upload_forbidden',
      message: 'only the user and the credential that created this upload session can use it',
    });
  return upload;
}

function assertPartNumber(upload: ArtifactUploadRecord, partNumber: number): void {
  if (partNumber > upload.partCount)
    throw new DomainError({
      status: 422,
      code: 'invalid_part_number',
      message: `part numbers are 1 to ${upload.partCount}`,
      details: { partCount: upload.partCount },
    });
}

function uploadNotOpenError(): DomainError {
  return new DomainError({
    status: 409,
    code: 'upload_not_open',
    message: 'this upload session does not accept parts',
  });
}

function assertAcceptsParts(upload: ArtifactUploadRecord): void {
  if (upload.status !== 'open') throw uploadNotOpenError();
  // sweeperは期限切れのセッションを定期的に記録する。それまでの間も期限はここで効かせる。
  if (new Date(upload.expiresAt) <= new Date())
    throw new DomainError({
      status: 409,
      code: 'upload_expired',
      message: 'the upload session has expired',
    });
}

async function assertRunAcceptsArtifacts(
  connection: Connection,
  projectId: string,
  runId: string,
): Promise<void> {
  const stage = await runLifecycleStage(connection, { projectId, runId });
  if (!stage) throw new DomainError({ status: 404, code: 'not_found', message: 'run not found' });
  if (stage === 'deleted')
    throw new DomainError({
      status: 409,
      code: 'run_deleted',
      message: 'artifacts cannot be registered to a deleted run',
    });
}

function partFailure(error: unknown): Error {
  if (error instanceof DomainError) return error;
  if (error instanceof ArtifactPartMismatchError)
    return error.mismatch === 'size'
      ? new DomainError({
        status: 422,
        code: 'part_size_mismatch',
        message: 'the part length does not match Content-Length',
      })
      : new DomainError({
        status: 422,
        code: 'part_checksum_mismatch',
        message: 'the SHA-256 of the part does not match',
      });
  if (error instanceof ArtifactUploadNotFoundError) return uploadNotOpenError();
  return new DomainError({
    status: 503,
    code: 'artifact_save_failed',
    message: 'failed to save the part',
  });
}
