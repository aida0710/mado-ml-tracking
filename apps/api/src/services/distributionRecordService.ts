import type { Distribution } from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import { transaction, type Connection, type Database } from '../db/database.js';
import {
  distributionContentDigest,
  normalizeDistributionInput,
} from '../domain/distributions/distributionDigest.js';
import { distributionConflict } from '../domain/distributions/distributionErrors.js';
import {
  assertDistributionInputsValid,
  assertNoDuplicateDistributionItems,
} from '../domain/distributions/distributionInputRules.js';
import type {
  DatasetVersionDistributionCreateInput,
  DistributionInputShape,
  RunDistributionCreateInput,
} from '../domain/distributions/distributionValidation.js';
import { notFound } from '../domain/errors.js';
import { assertNotFutureTimestamp } from '../domain/runSyncValidation.js';
import type { RequestMetadata } from '../http/requestMetadata.js';
import { writeAuditEvent } from '../repositories/auditRepository.js';
import {
  deleteDistribution,
  findDatasetVersionDistribution,
  findDatasetVersionDistributionsOfKeys,
  findRunDistributionsAt,
  insertDistributions,
  type DistributionInsert,
  type StoredDistribution,
} from '../repositories/distributionRepository.js';
import { assertDatasetVersionInDataset, findRun } from '../repositories/registryRepository.js';
import { requireProject } from './accessService.js';
import { auditActor, NO_REQUEST_METADATA, recordDenial } from './auditService.js';
import { assertRunRecordsWritable } from './runService.js';

type RunReference = { projectId: string; runId: string };
type DatasetVersionLocation = { projectId: string; datasetId: string; versionId: string };

/** 記録先の中で記録を見分けるもの。Runはkeyとstep、DatasetVersionはkey。 */
const identityOf = (record: { key: string; step: number | null }) =>
  JSON.stringify([record.key, record.step]);

function stepOf(distribution: Distribution): number | null {
  return distribution.source.kind === 'run' ? distribution.source.step : null;
}

/**
 * 記録済みの行と照らし、同じ内容の項目は保存済みのものを使い、違う内容なら409
 * distribution_conflict。まだ無い項目だけを返す。
 */
function selectNewItems(
  items: readonly DistributionInsert[],
  stored: readonly StoredDistribution[],
): DistributionInsert[] {
  const storedByIdentity = new Map(
    stored.map((record) => [
      identityOf({ key: record.distribution.key, step: stepOf(record.distribution) }),
      record,
    ]),
  );
  return items.filter((item) => {
    const existing = storedByIdentity.get(identityOf(item));
    if (existing && existing.contentDigest !== item.contentDigest)
      throw distributionConflict({ key: item.key, step: item.step });
    return !existing;
  });
}

/** 要求の順に、保存済みの記録を並べる。 */
function inRequestOrder(
  items: readonly DistributionInsert[],
  stored: readonly StoredDistribution[],
): Distribution[] {
  const byIdentity = new Map(
    stored.map(({ distribution }) => [
      identityOf({ key: distribution.key, step: stepOf(distribution) }),
      distribution,
    ]),
  );
  return items.map((item) => byIdentity.get(identityOf(item))!);
}

function toInserts(
  items: readonly (DistributionInputShape & { step?: number; timestamp?: string })[],
): DistributionInsert[] {
  return items.map((item) => {
    const normalized = normalizeDistributionInput(item);
    return {
      ...normalized,
      step: item.step ?? null,
      timestamp: item.timestamp ?? null,
      contentDigest: distributionContentDigest(normalized),
    };
  });
}

/**
 * 分布を記録・削除する。同じ記録先（Runのkeyとstep、DatasetVersionのkey）に同じ内容を送り直すと
 * 保存済みのものを返して増やさないので、SDKの再送とオフラインの後送りは冪等になる。
 */
export class DistributionRecordService {
  constructor(private readonly database: Database) {}

  /**
   * Runのstepごとの分布を記録する。Jobの終わったRunへの新しい記録は409 run_finalized。
   * 同じ内容の再送は、Runが終わったあとでも保存済みのものを返す。
   */
  async recordForRun(
    principal: Principal,
    reference: RunReference,
    input: RunDistributionCreateInput,
  ): Promise<Distribution[]> {
    assertDistributionInputsValid(input.items);
    assertNoDuplicateDistributionItems(input.items);
    const now = new Date();
    for (const [index, item] of input.items.entries())
      if (item.timestamp !== undefined)
        assertNotFutureTimestamp(item.timestamp, { now, field: `items.${index}.timestamp` });
    const items = toInserts(input.items);
    const keySteps = items.map((item) => ({ key: item.key, step: item.step! }));
    return transaction(this.database, async (connection) => {
      await requireProject(connection, principal, {
        projectId: reference.projectId,
        role: 'editor',
        scope: 'runs:write',
      });
      // Runのロックで同じRunへの記録を1つずつ進めるので、記録済みかの確かめが保存まで保たれる。
      const run = await findRun(connection, {
        projectId: reference.projectId,
        id: reference.runId,
        lock: true,
      });
      const newItems = selectNewItems(
        items,
        await findRunDistributionsAt(connection, { runId: run.id, keySteps }),
      );
      if (newItems.length) {
        await assertRunRecordsWritable(connection, run);
        await insertDistributions(connection, {
          owner: { projectId: reference.projectId, runId: run.id },
          createdBy: principal.user.id,
          items: newItems,
        });
      }
      return inRequestOrder(
        items,
        await findRunDistributionsAt(connection, { runId: run.id, keySteps }),
      );
    });
  }

  /**
   * DatasetVersionにkeyごとの分布を記録する。中身の説明なので、archiveしたDatasetのバージョンにも
   * 記録できる。時刻はサーバーの時刻。
   */
  async recordForDatasetVersion(
    principal: Principal,
    location: DatasetVersionLocation,
    input: DatasetVersionDistributionCreateInput,
  ): Promise<Distribution[]> {
    assertDistributionInputsValid(input.items);
    assertNoDuplicateDistributionItems(input.items);
    const items = toInserts(input.items);
    const keys = items.map((item) => item.key);
    return transaction(this.database, async (connection) => {
      await this.requireDatasetVersionForWrite(connection, principal, location);
      const datasetVersionId = location.versionId;
      const newItems = selectNewItems(
        items,
        await findDatasetVersionDistributionsOfKeys(connection, { datasetVersionId, keys }),
      );
      if (newItems.length)
        await insertDistributions(connection, {
          owner: { projectId: location.projectId, datasetVersionId },
          createdBy: principal.user.id,
          items: newItems,
        });
      return inRequestOrder(
        items,
        await findDatasetVersionDistributionsOfKeys(connection, { datasetVersionId, keys }),
      );
    });
  }

  /**
   * DatasetVersionの分布を消す。登録のあとに別の道具が計算して付けるものなので、計算の誤りを
   * 直せるよう消して付け直せる。Runの分布は消せない（メトリクスと同じ）。監査ログに残す。
   */
  async deleteFromDatasetVersion(
    principal: Principal,
    location: DatasetVersionLocation & { distributionId: string },
    request: RequestMetadata = NO_REQUEST_METADATA,
  ): Promise<void> {
    const { projectId, datasetId, versionId, distributionId } = location;
    const draft = {
      ...auditActor(principal),
      ...request,
      action: 'dataset.version.distribution.delete',
      resourceType: 'distribution',
      resourceId: distributionId,
      projectId,
      details: { datasetId, datasetVersionId: versionId },
    };
    await recordDenial(this.database, draft, () =>
      transaction(this.database, async (connection) => {
        await this.requireDatasetVersionForWrite(connection, principal, location);
        const distribution = await findDatasetVersionDistribution(connection, {
          projectId,
          datasetVersionId: versionId,
          id: distributionId,
        });
        if (!distribution) notFound('distribution');
        await deleteDistribution(connection, { projectId, id: distributionId });
        await writeAuditEvent(connection, {
          ...draft,
          outcome: 'success',
          details: { ...draft.details, key: distribution.key, kind: distribution.kind },
        });
      }),
    );
  }

  /** 記録・削除の権限を確かめ、バージョンをロックする。無いバージョンは404。 */
  private async requireDatasetVersionForWrite(
    connection: Connection,
    principal: Principal,
    location: DatasetVersionLocation,
  ): Promise<void> {
    await requireProject(connection, principal, {
      projectId: location.projectId,
      role: 'editor',
      scope: 'registry:write',
    });
    // 同じバージョンへの記録・削除をロックで1つずつ進めるので、記録済みかの確かめが保存まで保たれる。
    await assertDatasetVersionInDataset(connection, { ...location, lock: true });
  }
}
