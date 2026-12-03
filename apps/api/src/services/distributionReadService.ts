import {
  DISTRIBUTION_GROUP_ALL,
  MAX_GROUPED_RUNS,
  type DistributionHistory,
  type DistributionKeyList,
  type DistributionList,
  type DistributionQueryResult,
  type RunGroupBy,
} from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import type { Database } from '../db/database.js';
import { selectHistorySteps } from '../domain/distributions/distributionHistorySampling.js';
import {
  assembleDistributionQuery,
  type DistributionSourceGroup,
  type SourceDistributionRecord,
} from '../domain/distributions/distributionQueryAssembly.js';
import type {
  DistributionHistoryQuery,
  DistributionQueryInput,
  DistributionSourceSelectionInput,
} from '../domain/distributions/distributionValidation.js';
import {
  findDatasetVersionDistributionsOfKey,
  findLatestRunDistributionsOfKey,
  findRunDistributionsAtSteps,
  listDatasetVersionDistributions,
  listDistributionKeySummaries,
  listRunDistributionSteps,
} from '../repositories/distributionRepository.js';
import {
  assertDatasetVersionInDataset,
  assertProjectReferences,
  findRun,
} from '../repositories/registryRepository.js';
import { requireProject } from './accessService.js';
import { assignRunGroups } from './runGroupAssignment.js';
import type { RunSearchService } from './runSearchService.js';

/** 要求が選んだ対象。どれもそのProjectにあることを確かめ済み。 */
type ResolvedSources =
  | { kind: 'run'; runIds: string[] }
  | { kind: 'dataset_version'; datasetVersionIds: string[] };

/**
 * 分布を読む。権限はProjectのviewerと`read`。別のProjectや存在しない対象が混じれば、
 * どちらか区別せず404にする（`metrics/series`と同じ）。
 */
export class DistributionReadService {
  constructor(
    private readonly database: Database,
    private readonly runSearch: RunSearchService,
  ) {}

  async listForDatasetVersion(
    principal: Principal,
    location: { projectId: string; datasetId: string; versionId: string },
  ): Promise<DistributionList> {
    await this.requireViewer(principal, location.projectId);
    await assertDatasetVersionInDataset(this.database, { ...location, lock: false });
    return {
      items: await listDatasetVersionDistributions(this.database, {
        projectId: location.projectId,
        datasetVersionId: location.versionId,
      }),
    };
  }

  async keys(
    principal: Principal,
    projectId: string,
    selection: DistributionSourceSelectionInput,
  ): Promise<DistributionKeyList> {
    await this.requireViewer(principal, projectId);
    const sources = await this.resolveSources(principal, projectId, selection);
    const ids = sources.kind === 'run' ? sources.runIds : sources.datasetVersionIds;
    if (!ids.length) return { items: [] };
    return {
      items: await listDistributionKeySummaries(
        this.database,
        sources.kind === 'run' ? { runIds: ids } : { datasetVersionIds: ids },
      ),
    };
  }

  /**
   * 対象のkeyの記録を、対象ごとに（combine: none）か、まとめて（sum・mean）返す。Runは`step`を
   * 省けば各Runの最新のstep。groupByはRunだけで、`metrics/groups`と同じ規則で分ける。
   */
  async query(
    principal: Principal,
    projectId: string,
    query: DistributionQueryInput,
  ): Promise<DistributionQueryResult> {
    await this.requireViewer(principal, projectId);
    const sources = await this.resolveSources(principal, projectId, query);
    const sourceIds = sources.kind === 'run' ? sources.runIds : sources.datasetVersionIds;
    const records: SourceDistributionRecord[] = !sourceIds.length
      ? []
      : sources.kind === 'run'
        ? await findLatestRunDistributionsOfKey(this.database, {
            runIds: sourceIds,
            key: query.key,
            step: query.step,
          })
        : await findDatasetVersionDistributionsOfKey(this.database, {
            datasetVersionIds: sourceIds,
            key: query.key,
          });
    return assembleDistributionQuery({
      key: query.key,
      sourceIds,
      records: new Map(records.map((record) => [record.sourceId, record])),
      combine: query.combine,
      groups: await this.groupSources(projectId, {
        sourceIds,
        combine: query.combine,
        groupBy: query.groupBy,
      }),
    });
  }

  /**
   * 1つのRunの1つのkeyの記録をstep順に返す。種類と単位は最新のstepの記録のもので、違う種類の
   * stepは推移に入れない（数えない）。stepの数が`maxSteps`を超えたら間引く。
   */
  async history(
    principal: Principal,
    reference: { projectId: string; runId: string },
    query: DistributionHistoryQuery,
  ): Promise<DistributionHistory> {
    await this.requireViewer(principal, reference.projectId);
    const run = await findRun(this.database, { projectId: reference.projectId, id: reference.runId });
    const [latest] = await findLatestRunDistributionsOfKey(this.database, {
      runIds: [run.id],
      key: query.key,
    });
    if (!latest)
      return { key: query.key, kind: null, unit: null, points: [], sampled: false, totalSteps: 0 };
    const kind = latest.content.kind;
    const steps = await listRunDistributionSteps(this.database, { runId: run.id, key: query.key, kind });
    const selected = selectHistorySteps(steps, query.maxSteps);
    const points = await findRunDistributionsAtSteps(this.database, {
      runId: run.id,
      key: query.key,
      steps: selected.steps,
    });
    return {
      key: query.key,
      kind,
      unit: latest.unit,
      points: points.map(({ step, timestamp, content }) => ({ step: step!, timestamp, content })),
      sampled: selected.sampled,
      totalSteps: steps.length,
    };
  }

  private async requireViewer(principal: Principal, projectId: string): Promise<void> {
    await requireProject(this.database, principal, { projectId, role: 'viewer', scope: 'read' });
  }

  /** runIds・search・datasetVersionIdsのどれか1つを、そのProjectの対象のIDにする（要求の順）。 */
  private async resolveSources(
    principal: Principal,
    projectId: string,
    selection: DistributionSourceSelectionInput,
  ): Promise<ResolvedSources> {
    if (selection.datasetVersionIds) {
      await assertProjectReferences(this.database, {
        table: 'dataset_versions',
        projectId,
        ids: selection.datasetVersionIds,
      });
      return { kind: 'dataset_version', datasetVersionIds: selection.datasetVersionIds };
    }
    if (selection.runIds) {
      await assertProjectReferences(this.database, { table: 'runs', projectId, ids: selection.runIds });
      return { kind: 'run', runIds: selection.runIds };
    }
    return {
      kind: 'run',
      runIds: await this.runSearch.collectRunIds(principal, projectId, {
        conditions: selection.search!,
        maxRuns: MAX_GROUPED_RUNS,
      }),
    };
  }

  /** 合計・平均でまとめる組。groupByが無ければ全体で1つ。 */
  private async groupSources(
    projectId: string,
    request: { sourceIds: string[]; combine: DistributionQueryInput['combine']; groupBy?: RunGroupBy },
  ): Promise<DistributionSourceGroup[]> {
    if (request.combine === 'none' || !request.sourceIds.length) return [];
    if (!request.groupBy)
      return [{ groupKey: DISTRIBUTION_GROUP_ALL, label: '', sourceIds: request.sourceIds }];
    const assignments = await assignRunGroups(this.database, {
      projectId,
      runIds: request.sourceIds,
      groupBy: request.groupBy,
    });
    return assignments.map(({ groupKey, label, runIds }) => ({ groupKey, label, sourceIds: runIds }));
  }
}
