import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  type ArtifactMediaInfo,
  type MediaCompareGrid,
  type MediaTablePage,
  type RunMedia,
  type RunMediaKeySummary,
  type RunMediaPage,
  type Run,
} from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import { transaction, type Connection, type Database } from '../db/database.js';
import { DomainError, notFound } from '../domain/errors.js';
import {
  isMediaKindCompatible,
  type MediaCompareInput,
  type MediaTableQuery,
  type RunMediaCreateInput,
  type RunMediaCreateItemInput,
  type RunMediaListQuery,
} from '../domain/runMediaValidation.js';
import { findRun } from '../repositories/registryRepository.js';
import {
  findProjectArtifacts,
  findRunMedia,
  findRunMediaByIds,
  findRunMediaTriples,
  findRunIds,
  insertRunMedia,
  listComparedMedia,
  listMediaInfo,
  listRunMediaKeys,
  listRunMediaPage,
  type RunMediaRecord,
} from '../repositories/runMediaRepository.js';
import { requireProject } from './accessService.js';
import type { MediaTableService } from './mediaTableService.js';
import { assertRunRecordsWritable } from './runService.js';

type RunReference = { projectId: string; runId: string };
// PostgreSQLのunique_violation。
const UNIQUE_VIOLATION = '23505';

function contentUrl(projectId: string, artifactId: string): string {
  return `/api/projects/${projectId}/artifacts/${artifactId}/content`;
}

function sameItem(record: RunMediaRecord, item: RunMediaCreateItemInput, run: RunReference): boolean {
  return (
    record.projectId === run.projectId &&
    record.runId === run.runId &&
    record.source === 'native' &&
    record.key === item.key &&
    record.step === item.step &&
    record.kind === item.kind &&
    record.artifactId === item.artifactId &&
    record.caption === item.caption &&
    isDeepStrictEqual(record.metadata, item.metadata)
  );
}

function assertNoDuplicateItems(items: readonly RunMediaCreateItemInput[]): void {
  const ids = items.flatMap((item) => (item.id ? [item.id] : []));
  const triples = items.map((item) => JSON.stringify([item.key, item.step, item.artifactId]));
  if (new Set(ids).size !== ids.length || new Set(triples).size !== triples.length)
    throw new DomainError({
      status: 422,
      code: 'media_duplicate_item',
      message: 'items with the same id, or with the same key, step and artifact, are duplicated',
    });
}

export class RunMediaService {
  constructor(
    private readonly database: Database,
    private readonly tables: MediaTableService,
  ) {}

  /**
   * Runのメディアを登録する。同じidで同じ内容が既に保存されている項目はそのまま返すので、
   * オフラインからの再送はRunが終わったあとでも成功する。
   */
  async create(principal: Principal, reference: RunReference, input: RunMediaCreateInput): Promise<RunMedia[]> {
    assertNoDuplicateItems(input.items);
    return transaction(this.database, async (connection) => {
      await requireProject(connection, principal, {
        projectId: reference.projectId,
        role: 'editor',
        scope: 'runs:write',
      });
      // Runのロックで同じRunへの登録を1つずつ進めるので、下の重複の確認が成り立つ。
      const run = await findRun(connection, { projectId: reference.projectId, id: reference.runId, lock: true });
      const items = input.items.map((item) => ({ ...item, id: item.id ?? randomUUID() }));
      const stored = new Map(
        (await findRunMediaByIds(connection, items.map((item) => item.id))).map((record) => [record.id, record]),
      );
      for (const item of items) {
        const record = stored.get(item.id);
        if (record && !sameItem(record, item, { projectId: reference.projectId, runId: run.id }))
          throw new DomainError({
            status: 409,
            code: 'media_conflict',
            message: 'media with this id is already registered with different content',
          });
      }
      const newItems = items.filter((item) => !stored.has(item.id));
      if (newItems.length > 0) {
        await assertRunRecordsWritable(connection, run);
        await this.assertArtifactsUsable(connection, { projectId: reference.projectId, runId: run.id, items: newItems });
        if ((await findRunMediaTriples(connection, { runId: run.id, items: newItems })).length > 0)
          throw new DomainError({
            status: 409,
            code: 'media_exists',
            message: 'media with the same key, step and artifact is already registered',
          });
        try {
          await insertRunMedia(
            connection,
            newItems.map((item) => ({ ...item, projectId: reference.projectId, runId: run.id })),
          );
        } catch (error) {
          // その間に、クライアントが選んだ同じidを別のRunが取った。
          if ((error as { code?: string }).code === UNIQUE_VIOLATION)
            throw new DomainError({
              status: 409,
              code: 'media_conflict',
              message: 'media with this id is already registered with different content',
            });
          throw error;
        }
      }
      const records = new Map(
        (await findRunMediaByIds(connection, items.map((item) => item.id))).map((record) => [record.id, record]),
      );
      return this.toRunMedia(
        connection,
        reference.projectId,
        items.map((item) => records.get(item.id)!),
      );
    });
  }

  private async assertArtifactsUsable(
    connection: Connection,
    request: RunReference & { items: readonly RunMediaCreateItemInput[] },
  ): Promise<void> {
    const artifacts = new Map(
      (
        await findProjectArtifacts(connection, {
          projectId: request.projectId,
          ids: request.items.map((item) => item.artifactId),
        })
      ).map((artifact) => [artifact.id, artifact]),
    );
    for (const item of request.items) {
      const artifact = artifacts.get(item.artifactId);
      // 完了していないアップロードのsessionには、まだArtifactが無い。
      if (!artifact)
        throw new DomainError({
          status: 422,
          code: 'media_artifact_unavailable',
          message: 'specify an artifact whose upload has completed',
        });
      if (artifact.runId !== request.runId)
        throw new DomainError({
          status: 422,
          code: 'media_artifact_run',
          message: 'specify an artifact stored in the same run',
        });
      if (!isMediaKindCompatible(item.kind, artifact.mimeType))
        throw new DomainError({
          status: 422,
          code: 'media_kind_mismatch',
          message: 'the media kind does not match the MIME type of the artifact',
        });
      if (item.kind === 'table')
        await this.tables.load(connection, { projectId: request.projectId, artifactId: artifact.id });
    }
  }

  /** キーの順（listRunMediaKeysが並べる）。 */
  async keys(principal: Principal, reference: RunReference): Promise<RunMediaKeySummary[]> {
    await this.requireRunReader(principal, reference);
    return listRunMediaKeys(this.database, reference);
  }

  /** stepの順。 */
  async list(principal: Principal, query: RunReference & RunMediaListQuery): Promise<RunMediaPage> {
    await this.requireRunReader(principal, query);
    const page = await listRunMediaPage(this.database, query);
    const items = await this.toRunMedia(this.database, query.projectId, page.items);
    return page.nextCursor ? { items, nextCursor: page.nextCursor } : { items };
  }

  async compare(principal: Principal, projectId: string, input: MediaCompareInput): Promise<MediaCompareGrid> {
    await requireProject(this.database, principal, { projectId, role: 'viewer', scope: 'read' });
    const runIds = await findRunIds(this.database, { projectId, runIds: input.runIds });
    if (runIds.length !== input.runIds.length) notFound('run');
    const stored = await listComparedMedia(this.database, {
      projectId,
      runIds: input.runIds,
      key: input.key,
      kind: input.kind,
      steps: input.steps ?? null,
    });
    const media = await this.toRunMedia(this.database, projectId, stored);
    const rows = input.runIds.map((runId) => {
      const ofRun = media.filter((item) => item.runId === runId);
      const atStep = (step: number) => {
        const found = ofRun.filter((item) => item.step === step);
        return found.length > 0 ? found : null;
      };
      if (input.steps) return { runId, cells: input.steps.map(atStep) };
      // stepsが無ければ、各Runは自分の最新のstepを出す。そのキーが無いRunはnullのセル1つになる。
      const latest = ofRun.length > 0 ? Math.max(...ofRun.map((item) => item.step)) : null;
      return { runId, cells: [latest === null ? null : atStep(latest)] };
    });
    return { key: input.key, steps: input.steps ?? null, rows };
  }

  async table(
    principal: Principal,
    reference: RunReference & { mediaId: string },
    query: MediaTableQuery,
  ): Promise<MediaTablePage> {
    await this.requireRunReader(principal, reference);
    const media = await findRunMedia(this.database, { ...reference, id: reference.mediaId });
    if (!media) notFound('media');
    if (media.kind !== 'table')
      throw new DomainError({
        status: 422,
        code: 'media_not_table',
        message: 'this media is not a table',
      });
    return this.tables.page(
      this.database,
      { projectId: reference.projectId, runId: media.runId, artifactId: media.artifactId },
      query,
    );
  }

  private async requireRunReader(principal: Principal, reference: RunReference): Promise<Run> {
    await requireProject(this.database, principal, {
      projectId: reference.projectId,
      role: 'viewer',
      scope: 'read',
    });
    return findRun(this.database, { projectId: reference.projectId, id: reference.runId });
  }

  private async toRunMedia(
    connection: Connection,
    projectId: string,
    records: readonly RunMediaRecord[],
  ): Promise<RunMedia[]> {
    const mediaInfo = new Map<string, ArtifactMediaInfo>(
      (await listMediaInfo(connection, { projectId, artifactIds: records.map((record) => record.artifactId) })).map(
        (info) => [info.artifactId, info],
      ),
    );
    return records.map(({ projectId: _projectId, ...record }) => {
      const info = mediaInfo.get(record.artifactId);
      return {
        ...record,
        contentUrl: contentUrl(projectId, record.artifactId),
        thumbnailContentUrl: record.thumbnailArtifactId
          ? contentUrl(projectId, record.thumbnailArtifactId)
          : null,
        ...(info ? { mediaInfo: info } : {}),
      };
    });
  }
}
