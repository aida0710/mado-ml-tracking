import type { DatasetVersion, DatasetVersionStatisticsUpdate } from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import { first, transaction, type Connection, type Database } from '../db/database.js';
import {
  assertCountsChangeable,
  changedStatistics,
  type DatasetVersionStatistics,
} from '../domain/datasetVersionStatisticsChange.js';
import { notFound } from '../domain/errors.js';
import type { RequestMetadata } from '../http/requestMetadata.js';
import { writeAuditEvent } from '../repositories/auditRepository.js';
import {
  lockDatasetVersionStatistics,
  updateDatasetVersionStatistics,
  type DatasetVersionStatisticsTarget,
} from '../repositories/datasetVersionStatisticsRepository.js';
import { datasetVersionSelect } from '../repositories/registryRepository.js';
import { requireProject } from './accessService.js';
import {
  auditActor,
  NO_REQUEST_METADATA,
  recordDenial,
  type AuditEventDraft,
} from './auditService.js';

/** URLの`/:p/datasets/:id/versions/:v`が指すバージョン。 */
interface DatasetVersionLocation {
  projectId: string;
  datasetId: string;
  versionId: string;
}

const STATISTICS_AUDIT_ACTION = 'dataset.version.statistics.set';

/** 記録した数を直したことを残す監査イベントの、結果の前までの部分。 */
export function datasetVersionStatisticsAuditDraft(
  principal: Principal,
  change: { version: Pick<DatasetVersion, 'id' | 'projectId' | 'datasetId'>; request: RequestMetadata },
): AuditEventDraft {
  const { version } = change;
  return {
    ...auditActor(principal),
    ...change.request,
    action: STATISTICS_AUDIT_ACTION,
    resourceType: 'dataset_version',
    resourceId: version.id,
    projectId: version.projectId,
    details: { datasetId: version.datasetId },
  };
}

/**
 * 呼び出し元のトランザクションの中で、ロックしたバージョンの記録した数を直す。今と同じ値の項目は
 * 変えず、変わる項目が無ければ何も書かない（DBは何も変えない更新を断る）。ファイルの一覧を持つ
 * バージョンのファイル数と合計バイト数を変える要求は409。直したら、前と後の値を監査に残す。
 * 変えたかどうかを返す。
 */
export async function applyDatasetVersionStatistics(
  connection: Connection,
  change: {
    target: DatasetVersionStatisticsTarget;
    requested: DatasetVersionStatisticsUpdate;
    audit: AuditEventDraft;
  },
): Promise<boolean> {
  const { target } = change;
  const changed = changedStatistics(target, change.requested);
  assertCountsChangeable(target, changed);
  if (Object.keys(changed).length === 0) return false;
  const previous: DatasetVersionStatistics = {
    fileCount: target.fileCount,
    totalSize: target.totalSize,
    durationSeconds: target.durationSeconds,
  };
  const statistics = { ...previous, ...changed };
  await updateDatasetVersionStatistics(connection, { id: target.id, statistics });
  await writeAuditEvent(connection, {
    ...change.audit,
    outcome: 'success',
    details: {
      ...change.audit.details,
      ...statistics,
      previousFileCount: previous.fileCount,
      previousTotalSize: previous.totalSize,
      previousDurationSeconds: previous.durationSeconds,
    },
  });
  return true;
}

/**
 * 登録済みのバージョンに記録した数（ファイル数・合計バイト数・メディアの長さの合計）を直す。
 * 作業中に増えていく参照のバージョンの数を、あとから追いかけるためのもの。
 */
export class DatasetVersionStatisticsService {
  constructor(private readonly database: Database) {}

  set(
    principal: Principal,
    change: { location: DatasetVersionLocation; input: DatasetVersionStatisticsUpdate },
    request: RequestMetadata = NO_REQUEST_METADATA,
  ): Promise<DatasetVersion> {
    const location = normalizedLocation(change.location);
    const draft = datasetVersionStatisticsAuditDraft(principal, {
      version: { id: location.versionId, projectId: location.projectId, datasetId: location.datasetId },
      request,
    });
    return recordDenial(
      this.database,
      { ...draft, details: { ...draft.details, ...change.input } },
      () =>
        transaction(this.database, async (connection) => {
          await requireProject(connection, principal, {
            projectId: location.projectId,
            role: 'editor',
            scope: 'registry:write',
          });
          const target = await lockDatasetVersionStatistics(connection, location);
          if (!target) notFound('dataset version');
          await applyDatasetVersionStatistics(connection, {
            target,
            requested: change.input,
            audit: draft,
          });
          return (await first<DatasetVersion>(
            connection,
            `${datasetVersionSelect} WHERE v.project_id=$1 AND v.id=$2`,
            [location.projectId, target.id],
          ))!;
        }),
    );
  }
}

// 監査のIDを、DBが返す形（小文字）にそろえる。
function normalizedLocation(location: DatasetVersionLocation): DatasetVersionLocation {
  return {
    projectId: location.projectId.toLowerCase(),
    datasetId: location.datasetId.toLowerCase(),
    versionId: location.versionId.toLowerCase(),
  };
}
