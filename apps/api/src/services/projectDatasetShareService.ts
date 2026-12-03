import type { ProjectDatasetShares } from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import { first, transaction, type Database } from '../db/database.js';
import { DomainError, notFound } from '../domain/errors.js';
import type { RequestMetadata } from '../http/requestMetadata.js';
import { writeAuditEvent } from '../repositories/auditRepository.js';
import {
  isProjectDataDownstream,
  listProjectDatasetShares,
  lockProjectDatasetShares,
} from '../repositories/projectDatasetShareRepository.js';
import { requireProject } from './accessService.js';
import {
  auditActor,
  NO_REQUEST_METADATA,
  recordDenial,
  type AuditEventDraft,
} from './auditService.js';

interface ProjectDatasetShareTarget {
  projectId: string;
  sharedWithProjectId: string;
}

/**
 * Projectのデータセットを別のProjectへ共有する。共有元の管理者が決め、共有先の権限は要らない
 * （共有先に渡すのは共有元のデータセットを読むことだけなので）。
 */
export class ProjectDatasetShareService {
  constructor(private readonly database: Database) {}

  async list(principal: Principal, projectId: string): Promise<ProjectDatasetShares> {
    await requireProject(this.database, principal, { projectId, role: 'viewer', scope: 'read' });
    return listProjectDatasetShares(this.database, projectId);
  }

  async share(
    principal: Principal,
    target: ProjectDatasetShareTarget,
    request: RequestMetadata = NO_REQUEST_METADATA,
  ): Promise<ProjectDatasetShares> {
    const draft = shareAuditDraft(principal, target, request, 'project.dataset_share.create');
    return recordDenial(this.database, draft, () =>
      transaction(this.database, async (connection) => {
        await requireProject(connection, principal, {
          projectId: target.projectId,
          role: 'admin',
          scope: 'admin',
        });
        if (target.projectId === target.sharedWithProjectId)
          throw new DomainError({
            status: 422,
            code: 'dataset_share_self',
            message: 'a project cannot share its datasets with itself',
          });
        const sharedWith = await first(
          connection,
          'SELECT 1 FROM projects WHERE id=$1 AND archived_at IS NULL',
          [target.sharedWithProjectId],
        );
        if (!sharedWith) notFound('project');
        await lockProjectDatasetShares(connection);
        // 共有先から共有元へデータが既に流れているなら、共有すると来歴が循環できる。
        if (
          await isProjectDataDownstream(connection, {
            from: target.sharedWithProjectId,
            to: target.projectId,
          })
        )
          throw new DomainError({
            status: 422,
            code: 'dataset_share_cycle',
            message:
              'data already flows from that project into this one, so sharing back would make the lineage circular',
          });
        const inserted = await connection.query(
          `INSERT INTO project_dataset_shares(project_id,shared_with_project_id,created_by)
          VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,
          [target.projectId, target.sharedWithProjectId, principal.user.id],
        );
        if (inserted.rowCount) await writeAuditEvent(connection, { ...draft, outcome: 'success' });
        return listProjectDatasetShares(connection, target.projectId);
      }),
    );
  }

  /** 共有をやめる。共有先が既に親にしたバージョンの記録は残る。 */
  async unshare(
    principal: Principal,
    target: ProjectDatasetShareTarget,
    request: RequestMetadata = NO_REQUEST_METADATA,
  ): Promise<void> {
    const draft = shareAuditDraft(principal, target, request, 'project.dataset_share.delete');
    await recordDenial(this.database, draft, () =>
      transaction(this.database, async (connection) => {
        await requireProject(connection, principal, {
          projectId: target.projectId,
          role: 'admin',
          scope: 'admin',
        });
        await lockProjectDatasetShares(connection);
        const deleted = await connection.query(
          'DELETE FROM project_dataset_shares WHERE project_id=$1 AND shared_with_project_id=$2',
          [target.projectId, target.sharedWithProjectId],
        );
        if (!deleted.rowCount) notFound('dataset share');
        await writeAuditEvent(connection, { ...draft, outcome: 'success' });
      }),
    );
  }
}

function shareAuditDraft(
  principal: Principal,
  target: ProjectDatasetShareTarget,
  request: RequestMetadata,
  action: string,
): AuditEventDraft {
  return {
    ...auditActor(principal),
    ...request,
    action,
    resourceType: 'project',
    resourceId: target.sharedWithProjectId,
    projectId: target.projectId,
    details: { sharedWithProjectId: target.sharedWithProjectId },
  };
}
