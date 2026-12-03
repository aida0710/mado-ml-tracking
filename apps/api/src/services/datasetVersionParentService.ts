import type { DatasetVersionParentPage } from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import { transaction, type Database } from '../db/database.js';
import { DomainError } from '../domain/errors.js';
import type { DatasetVersionParentCreateInput } from '../domain/datasetVersionParentValidation.js';
import type { RequestMetadata } from '../http/requestMetadata.js';
import { writeAuditEvent } from '../repositories/auditRepository.js';
import {
  findDatasetVersionParents,
  type DatasetVersionParentLocation,
} from '../repositories/datasetVersionParentRepository.js';
import {
  hasLineageAncestor,
  lockProjectLineage,
} from '../repositories/lineageMutationRepository.js';
import {
  findSharedDatasetVersionProjects,
  lockProjectDatasetShares,
} from '../repositories/projectDatasetShareRepository.js';
import { requireProject } from './accessService.js';
import {
  auditActor,
  NO_REQUEST_METADATA,
  recordDenial,
  type AuditEventDraft,
} from './auditService.js';
import { lockDatasetsOfVersions } from './datasetVersionReferences.js';

/**
 * 中身の同一性や学習の入力を変えずに、過去の由来の記録を補う。親は同じProjectのバージョンか、
 * このProjectへデータセットを共有しているProjectのバージョン。
 */
export class DatasetVersionParentService {
  constructor(private readonly database: Database) {}

  async get(
    principal: Principal,
    location: DatasetVersionParentLocation,
  ): Promise<DatasetVersionParentPage> {
    await requireProject(this.database, principal, {
      projectId: location.projectId,
      role: 'viewer',
      scope: 'read',
    });
    return findDatasetVersionParents(this.database, location);
  }

  async append(
    principal: Principal,
    registration: {
      location: DatasetVersionParentLocation;
      input: DatasetVersionParentCreateInput;
    },
    request: RequestMetadata = NO_REQUEST_METADATA,
  ): Promise<DatasetVersionParentPage> {
    const { location, input } = registration;
    const draft: AuditEventDraft = {
      ...auditActor(principal),
      ...request,
      action: 'dataset.version.parents.append',
      resourceType: 'dataset_version',
      resourceId: location.versionId,
      projectId: location.projectId,
      // evidenceには非公開のURLが含まれることがある。evidenceは保護された由来の記録の側で持つ。
      details: {
        datasetId: location.datasetId,
        parentDatasetVersionIds: input.parentDatasetVersionIds,
      },
    };
    return recordDenial(this.database, draft, () =>
      transaction(this.database, async (connection) => {
        await requireProject(connection, principal, {
          projectId: location.projectId,
          role: 'editor',
          scope: 'registry:write',
        });
        await lockProjectDatasetShares(connection);
        await lockProjectLineage(connection, location.projectId);
        const sharedParentProjects = await findSharedDatasetVersionProjects(connection, {
          projectId: location.projectId,
          ids: input.parentDatasetVersionIds,
        });
        await lockDatasetsOfVersions(connection, {
          projectId: location.projectId,
          versionIds: [
            location.versionId,
            ...input.parentDatasetVersionIds.filter((id) => !sharedParentProjects.has(id)),
          ],
        });
        for (const [projectId, versionIds] of groupByProject(sharedParentProjects))
          await lockDatasetsOfVersions(connection, { projectId, versionIds });
        const current = await findDatasetVersionParents(connection, location);
        const addedParents = input.parentDatasetVersionIds.filter(
          (id) => !current.parentDatasetVersionIds.includes(id),
        );
        if (!addedParents.length) return current;
        // 共有元のバージョンの祖先は共有元とその上流にしかない。共有はProjectの間で循環しない
        // （ProjectDatasetShareServiceが確かめる）ので、循環を調べるのは同じProjectの親だけでよい。
        const sameProjectParents = addedParents.filter((id) => !sharedParentProjects.has(id));
        if (
          sameProjectParents.includes(location.versionId) ||
          (await hasLineageAncestor(connection, {
            projectId: location.projectId,
            ancestorId: location.versionId,
            descendantIds: sameProjectParents,
          }))
        )
          throw new DomainError({
            status: 422,
            code: 'dataset_parent_cycle',
            message: 'adding the parent makes the data lineage circular',
          });
        await connection.query(
          `INSERT INTO dataset_version_parent_additions
        (project_id,dataset_version_id,parent_dataset_version_id,parent_project_id,reason,evidence,created_by)
        SELECT $1,$2,parent.id,parent.project_id,$5,$6,$7
        FROM unnest($3::uuid[],$4::uuid[]) AS parent(id,project_id)`,
          [
            location.projectId,
            location.versionId,
            addedParents,
            addedParents.map((id) => sharedParentProjects.get(id) ?? location.projectId),
            input.reason,
            JSON.stringify(input.evidence),
            principal.user.id,
          ],
        );
        await writeAuditEvent(connection, {
          ...draft,
          outcome: 'success',
          details: { datasetId: location.datasetId, parentDatasetVersionIds: addedParents },
        });
        return findDatasetVersionParents(connection, location);
      }),
    );
  }
}

/** バージョンのID→Projectを、Projectごとのバージョンの一覧にする。 */
function groupByProject(projectByVersion: Map<string, string>): Map<string, string[]> {
  const versionsByProject = new Map<string, string[]>();
  for (const [versionId, projectId] of projectByVersion)
    versionsByProject.set(projectId, [...(versionsByProject.get(projectId) ?? []), versionId]);
  return versionsByProject;
}
