import {
  SYNC_CLOCK_SKEW_SECONDS,
  type JsonObject,
  type OpenLineageIngestResult,
  type Run,
} from '@mmt/contracts';
import type { Principal } from '../auth/principal.js';
import { first, transaction, type Connection, type Database } from '../db/database.js';
import { assertReferenceDigest } from '../domain/datasetReferenceDigest.js';
import { DomainError } from '../domain/errors.js';
import {
  datasetVersionLabelOf,
  experimentNameOf,
  MMT_DATASET_VERSION_FACET,
  outputVersionOf,
  runNameOf,
  runParametersOf,
  runTagsOf,
  terminalStatusOf,
  type OpenLineageDataset,
  type OpenLineageOutputVersion,
  type OpenLineageRunEvent,
} from '../domain/openLineageEvent.js';
import { isTerminalStatus } from '../domain/runTransitions.js';
import type { RequestMetadata } from '../http/requestMetadata.js';
import { writeAuditEvent } from '../repositories/auditRepository.js';
import { lockDatasetVersionStatistics } from '../repositories/datasetVersionStatisticsRepository.js';
import { findRun } from '../repositories/registryRepository.js';
import {
  findChangedParamKeys,
  findSyncRunOwnership,
  lockSyncRunId,
  markSyncRunEnded,
  markSyncRunStarted,
  mergeSyncRunRecords,
  type SyncRunOwnership,
} from '../repositories/runSyncRepository.js';
import { rejectJobToken, requireProject, requireScope } from './accessService.js';
import { auditActor, NO_REQUEST_METADATA, recordDenial } from './auditService.js';
import type { DataCatalogConnectionService } from './dataCatalogConnectionService.js';
import { registerDatasetVersion } from './datasetVersionRegistration.js';
import { assertInputDatasetVersionsUsable } from './datasetVersionReferences.js';
import {
  applyDatasetVersionStatistics,
  datasetVersionStatisticsAuditDraft,
} from './datasetVersionStatisticsService.js';
import type { RunCompletionService } from './runCompletionService.js';
import type { RunService } from './runService.js';

// Run.syncOriginに入れる記録元。OpenLineageから来たRunだと画面とAPIで分かるようにする。
const OPENLINEAGE_RUN_ORIGIN = 'openlineage';
// 受け口の作るRunの種類。OpenLineageのJobは取得・変換などの処理で、学習かどうかは分からない。
const OPENLINEAGE_RUN_KIND = 'processing';
// 出力のバージョンを作るときの同一性のロック。4183は以前MLflowのデータセットが使っていたので避けた。
const OPENLINEAGE_VERSION_LOCK_NAMESPACE = 4184;

/**
 * OpenLineageのRunEventを、MMTのRun・データセット・バージョンに当てる。RunのIDはイベントの
 * runIdなので、同じイベントを送り直しても同じRunに当たり、結果は変わらない。
 *
 * - 最初のイベントでRunを作り、Jobごとのexperiment（`<namespace>/<name>`）に置く。処理の設定は
 *   `mmt_run`のfacetでRunのパラメータになる。
 * - 入力は、登録済みのバージョンを`version`のfacetで指す。Runの入力になり、Lineageの辺になる。
 * - 出力は、COMPLETEのときだけバージョンを作る（変えられないので、終わったデータだけ載せる）。
 *   uri・digest・ファイルの一覧は`mmt_datasetVersion`のfacetで受け取り、バージョンの生成元は
 *   このRunになる。同じRunが同じバージョンを送り直したときは、一覧を持たないバージョンの
 *   記録した数（ファイル数・合計バイト数・長さ）だけを直す。
 * - COMPLETE・FAIL・ABORTでRunを終える。RUNNINGとOTHERは状態を変えない。
 */
export class OpenLineageService {
  constructor(
    private readonly database: Database,
    private readonly dependencies: {
      runs: RunService;
      runCompletion: RunCompletionService;
      dataCatalog: Pick<DataCatalogConnectionService, 'resolveStorageConnectionId'>;
    },
  ) {}

  async ingest(
    principal: Principal,
    target: { projectId: string; event: OpenLineageRunEvent },
    request: RequestMetadata = NO_REQUEST_METADATA,
  ): Promise<OpenLineageIngestResult> {
    const { projectId, event } = target;
    assertNotFutureEventTime(event.eventTime, new Date());
    const draft = {
      ...auditActor(principal),
      ...request,
      action: 'run.openlineage.create',
      resourceType: 'run',
      resourceId: event.run.runId,
      projectId,
      details: {},
    };
    return recordDenial(this.database, draft, () =>
      transaction(this.database, async (connection) => {
        // Job tokenのRunはそのworkerが記録する。受け口は手で動かす処理のためのもの。
        rejectJobToken(principal);
        await requireProject(connection, principal, {
          projectId,
          role: 'editor',
          scope: 'runs:write',
        });
        const outputs = terminalStatusOf(event.eventType) === 'finished' ? event.outputs : [];
        if (outputs.length > 0) requireScope(principal, 'registry:write');
        await lockSyncRunId(connection, event.run.runId);
        const { run, created } = await this.findOrStartRun(connection, {
          principal,
          projectId,
          event,
        });
        if (created)
          await writeAuditEvent(connection, {
            ...draft,
            outcome: 'success',
            details: { job: experimentNameOf(event.job), eventType: event.eventType },
          });
        const endedBefore = isTerminalStatus(run.status);
        if (!created)
          await addRunParameters(connection, {
            run,
            parameters: runParametersOf(event),
            endedBefore,
          });
        const inputDatasetVersionIds = await this.linkInputs(connection, {
          projectId,
          run,
          inputs: event.inputs,
          endedBefore,
        });
        const outputDatasetVersionIds = await this.registerOutputs(connection, {
          projectId,
          runId: run.id,
          event,
          outputs,
          endedBefore,
          sender: { principal, request },
        });
        const ended = await this.applyTerminalStatus(connection, { run, event });
        return {
          runId: run.id,
          runCreated: created,
          runStatus: ended.status,
          inputDatasetVersionIds,
          outputDatasetVersionIds,
        };
      }),
    );
  }

  private async findOrStartRun(
    connection: Connection,
    request: { principal: Principal; projectId: string; event: OpenLineageRunEvent },
  ): Promise<{ run: Run; created: boolean }> {
    const { principal, projectId, event } = request;
    const runId = event.run.runId;
    const existing = await findSyncRunOwnership(connection, runId, { lock: false });
    if (existing) {
      assertOpenLineageRunOwned(existing, { projectId, userId: principal.user.id });
      return { run: await findRun(connection, { projectId, id: runId, lock: true }), created: false };
    }
    const queued = await this.dependencies.runs.insertRun(connection, {
      id: runId,
      projectId,
      createdBy: principal.user.id,
      input: {
        experimentId: await findOrCreateExperiment(connection, {
          projectId,
          name: experimentNameOf(event.job),
        }),
        name: runNameOf(event),
        kind: OPENLINEAGE_RUN_KIND,
        parameters: runParametersOf(event),
        tags: runTagsOf(event),
        inputDatasetVersionIds: [],
        environment: {},
      },
    });
    // 送り手で既に始まっていた処理なので、最初に届いたイベントの時刻を開始にする。
    const run = await markSyncRunStarted(connection, {
      runId,
      startedAt: event.eventTime,
      origin: OPENLINEAGE_RUN_ORIGIN,
    });
    await this.dependencies.runCompletion.recordStatusChange(connection, {
      previousStatus: queued.status,
      run,
    });
    return { run, created: true };
  }

  private async linkInputs(
    connection: Connection,
    request: { projectId: string; run: Run; inputs: OpenLineageDataset[]; endedBefore: boolean },
  ): Promise<string[]> {
    const { projectId, run } = request;
    const linked = new Set(run.inputDatasetVersionIds);
    const requested: string[] = [];
    for (const input of request.inputs) {
      const id = await findInputVersionId(connection, { projectId, dataset: input });
      requested.push(id);
    }
    const unique = [...new Set(requested)];
    const added = unique.filter((id) => !linked.has(id));
    if (added.length === 0) return unique;
    if (request.endedBefore) runAlreadyEnded(run);
    await assertInputDatasetVersionsUsable(connection, { projectId, ids: added });
    await connection.query('UPDATE runs SET input_dataset_version_ids=$2::uuid[] WHERE id=$1', [
      run.id,
      [...linked, ...added],
    ]);
    return unique;
  }

  private async registerOutputs(
    connection: Connection,
    request: {
      projectId: string;
      runId: string;
      event: OpenLineageRunEvent;
      outputs: OpenLineageDataset[];
      endedBefore: boolean;
      /** 送り直しで数を直したときの監査に残す、送り手。 */
      sender: { principal: Principal; request: RequestMetadata };
    },
  ): Promise<string[]> {
    const { projectId, runId, event } = request;
    const versions = request.outputs.map((dataset) => ({
      dataset,
      version: requireOutputVersion(dataset, event),
    }));
    // 2つのRunが同じバージョンの組を逆の順で送っても、ロックの順が同じになるよう並べる。
    versions.sort((left, right) =>
      versionIdentity(left.dataset, left.version).localeCompare(
        versionIdentity(right.dataset, right.version),
      ),
    );
    const ids: string[] = [];
    for (const { dataset, version } of versions) {
      const dataCatalogStorageConnectionId = await this.dependencies.dataCatalog.resolveStorageConnectionId({
        uri: version.uri,
        storageConnectionId: version.dataCatalogStorageConnectionId,
      });
      await connection.query('SELECT pg_advisory_xact_lock($1,hashtext($2))', [
        OPENLINEAGE_VERSION_LOCK_NAMESPACE,
        `${projectId}:${versionIdentity(dataset, version)}`,
      ]);
      const datasetId = await findOrCreateDataset(connection, {
        projectId,
        dataset,
        description: version.description,
      });
      const existing = await first<{ id: string; uri: string; digest: string; sourceRunId: string | null }>(
        connection,
        'SELECT id,uri,digest,source_run_id FROM dataset_versions WHERE dataset_id=$1 AND version=$2',
        [datasetId, version.version],
      );
      if (existing) {
        if (existing.uri !== version.uri || existing.digest !== version.digest || existing.sourceRunId !== runId)
          throw new DomainError({
            status: 409,
            code: 'openlineage_dataset_version_conflict',
            message: `${dataset.namespace}/${dataset.name} ${version.version} already exists with a different uri, digest or source run`,
            details: { datasetVersionId: existing.id },
          });
        // 数を直すのはバージョンの中身を変えないので、終わったRunの送り直しでもよい。
        await refreshUnlistedStatistics(connection, {
          location: { projectId, datasetId, versionId: existing.id },
          version,
          sender: request.sender,
        });
        ids.push(existing.id);
        continue;
      }
      if (request.endedBefore) runAlreadyEnded({ id: runId });
      const registered = await registerDatasetVersion(connection, {
        projectId,
        datasetId,
        version: version.version,
        uri: version.uri,
        digest: version.digest,
        files: version.files,
        dataCatalogStorageConnectionId,
        schema: version.schema,
        metadata: version.metadata,
        sourceRunId: runId,
        parentDatasetVersionIds: [],
        actor: { type: 'callerAuthorized' },
        statistics: version.statistics,
      });
      ids.push(registered.id);
    }
    return ids;
  }

  private async applyTerminalStatus(
    connection: Connection,
    request: { run: Run; event: OpenLineageRunEvent },
  ): Promise<Run> {
    const { event } = request;
    const status = terminalStatusOf(event.eventType);
    const run = await findRun(connection, { projectId: request.run.projectId, id: request.run.id });
    if (!status || run.status === status) return run;
    if (isTerminalStatus(run.status))
      throw new DomainError({
        status: 409,
        code: 'openlineage_status_conflict',
        message: `the run already ended as ${run.status}, so it cannot become ${status}`,
        details: { runStatus: run.status, requestedStatus: status },
      });
    if (run.startedAt !== null && Date.parse(event.eventTime) < Date.parse(run.startedAt))
      throw new DomainError({
        status: 422,
        code: 'openlineage_ended_before_start',
        message: 'eventTime of the ending event is before the start of the run',
      });
    const ended = await markSyncRunEnded(connection, {
      runId: run.id,
      status,
      endedAt: event.eventTime,
      error: status === 'failed' ? (event.run.facets.errorMessage?.message ?? null) : null,
    });
    await this.dependencies.runCompletion.recordStatusChange(connection, {
      previousStatus: run.status,
      run: ended,
    });
    return ended;
  }
}

/**
 * 送り直された出力のfacetの数で、一覧を持たない参照のバージョンの記録した数を直す。facetが省いた
 * 項目は変えない。一覧を持つバージョンの数は一覧から決まるので、今までどおり何もしない。
 */
async function refreshUnlistedStatistics(
  connection: Connection,
  refresh: {
    location: { projectId: string; datasetId: string; versionId: string };
    version: OpenLineageOutputVersion;
    sender: { principal: Principal; request: RequestMetadata };
  },
): Promise<void> {
  const { statistics } = refresh.version;
  if (Object.values(statistics).every((value) => value === undefined)) return;
  const target = await lockDatasetVersionStatistics(connection, refresh.location);
  if (!target || target.hasFileList) return;
  await applyDatasetVersionStatistics(connection, {
    target,
    requested: statistics,
    audit: datasetVersionStatisticsAuditDraft(refresh.sender.principal, {
      version: target,
      request: refresh.sender.request,
    }),
  });
}

/** 同じIDのRunが別の利用者・別のProject・Jobのものなら、送り直しではなく衝突。 */
function assertOpenLineageRunOwned(
  ownership: SyncRunOwnership,
  owner: { projectId: string; userId: string },
): void {
  if (
    ownership.projectId !== owner.projectId ||
    ownership.createdBy !== owner.userId ||
    ownership.hasJob ||
    ownership.lifecycleStage !== 'active'
  )
    throw new DomainError({
      status: 409,
      code: 'openlineage_run_conflict',
      message: 'this runId is used by another run, so the event cannot be applied to it',
    });
}

/**
 * 2つ目以降のイベントの設定を足す。記録済みの設定は変えられない（同期の後送りと同じ決まり）。
 * 終わったRunに新しい設定は足さない。送り直し（同じ設定）は通る。
 */
async function addRunParameters(
  connection: Connection,
  request: { run: Run; parameters: JsonObject; endedBefore: boolean },
): Promise<void> {
  const { run, parameters } = request;
  const changedKeys = await findChangedParamKeys(connection, { runId: run.id, params: parameters });
  if (changedKeys.length > 0)
    throw new DomainError({
      status: 409,
      code: 'openlineage_parameter_conflict',
      message: `the run already has different values for these parameters: ${changedKeys.join(', ')}`,
      details: { keys: changedKeys },
    });
  const addedKeys = Object.keys(parameters).filter((key) => !Object.hasOwn(run.parameters, key));
  if (addedKeys.length === 0) return;
  if (request.endedBefore) runAlreadyEnded(run);
  await mergeSyncRunRecords(connection, { runId: run.id, params: parameters, tags: {} });
}

/** 終わったRunの入力と出力は変えない。送り直し（同じ入力と出力）は通る。 */
function runAlreadyEnded(run: Pick<Run, 'id'>): never {
  throw new DomainError({
    status: 409,
    code: 'openlineage_run_ended',
    message: `run ${run.id} has already ended, so its inputs and outputs cannot be added`,
  });
}

function assertNotFutureEventTime(eventTime: string, now: Date): void {
  if (Date.parse(eventTime) - now.getTime() > SYNC_CLOCK_SKEW_SECONDS * 1000)
    throw new DomainError({
      status: 422,
      code: 'openlineage_event_time_in_future',
      message: 'eventTime is in the future; check the clock of the sender',
    });
}

function requireOutputVersion(
  dataset: OpenLineageDataset,
  event: OpenLineageRunEvent,
): OpenLineageOutputVersion {
  const version = outputVersionOf(dataset, event);
  if (!version)
    throw new DomainError({
      status: 422,
      code: 'openlineage_output_version_required',
      message: `output ${dataset.namespace}/${dataset.name} needs the version facet and the ${MMT_DATASET_VERSION_FACET} facet (uri and digest)`,
    });
  assertReferenceDigest(version.digest);
  return version;
}

function versionIdentity(dataset: OpenLineageDataset, version: OpenLineageOutputVersion): string {
  return JSON.stringify([dataset.namespace, dataset.name, version.version]);
}

async function findInputVersionId(
  connection: Connection,
  request: { projectId: string; dataset: OpenLineageDataset },
): Promise<string> {
  const { dataset } = request;
  const version = datasetVersionLabelOf(dataset);
  if (!version)
    throw new DomainError({
      status: 422,
      code: 'openlineage_input_version_required',
      message: `input ${dataset.namespace}/${dataset.name} needs the version facet to name a dataset version`,
    });
  const found = await first<{ id: string }>(
    connection,
    `SELECT v.id FROM dataset_versions v JOIN datasets d ON d.id=v.dataset_id
    WHERE v.project_id=$1 AND d.namespace=$2 AND d.name=$3 AND v.version=$4`,
    [request.projectId, dataset.namespace, dataset.name, version],
  );
  if (!found)
    throw new DomainError({
      status: 422,
      code: 'openlineage_input_not_found',
      message: `input ${dataset.namespace}/${dataset.name} ${version} is not registered in this project`,
    });
  return found.id;
}

async function findOrCreateExperiment(
  connection: Connection,
  request: { projectId: string; name: string },
): Promise<string> {
  const inserted = await first<{ id: string }>(
    connection,
    'INSERT INTO experiments(project_id,name) VALUES($1,$2) ON CONFLICT(project_id,name) DO NOTHING RETURNING id',
    [request.projectId, request.name],
  );
  if (inserted) return inserted.id;
  return (await first<{ id: string }>(
    connection,
    'SELECT id FROM experiments WHERE project_id=$1 AND name=$2',
    [request.projectId, request.name],
  ))!.id;
}

async function findOrCreateDataset(
  connection: Connection,
  request: { projectId: string; dataset: OpenLineageDataset; description: string },
): Promise<string> {
  const { projectId, dataset } = request;
  const inserted = await first<{ id: string }>(
    connection,
    `INSERT INTO datasets(project_id,namespace,name,description) VALUES($1,$2,$3,$4)
    ON CONFLICT(project_id,namespace,name) DO NOTHING RETURNING id`,
    [projectId, dataset.namespace, dataset.name, request.description],
  );
  if (inserted) return inserted.id;
  return (await first<{ id: string }>(
    connection,
    'SELECT id FROM datasets WHERE project_id=$1 AND namespace=$2 AND name=$3',
    [projectId, dataset.namespace, dataset.name],
  ))!.id;
}
