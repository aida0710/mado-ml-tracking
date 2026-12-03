import type {
  Distribution,
  DistributionContent,
  DistributionKeySummary,
  DistributionKind,
  DistributionValueType,
} from '@mmt/contracts';
import { first, rows, type Connection } from '../db/database.js';
import type { SourceDistributionRecord } from '../domain/distributions/distributionQueryAssembly.js';

// distributions表（migration 081）の読み書き。

/** 保存した記録と、再送が同じ内容かを比べるdigest。 */
export interface StoredDistribution {
  distribution: Distribution;
  contentDigest: string;
}

/** 新しく保存する記録。`timestamp`がnullならDBの現在時刻（トランザクションの開始時刻）。 */
export interface DistributionInsert {
  key: string;
  step: number | null;
  unit: string | null;
  content: DistributionContent;
  contentDigest: string;
  timestamp: string | null;
}

/** 記録先。RunかDatasetVersionのどちらか。 */
export type DistributionOwner =
  | { projectId: string; runId: string }
  | { projectId: string; datasetVersionId: string };

interface DistributionRow {
  id: string;
  projectId: string;
  runId: string | null;
  datasetVersionId: string | null;
  key: string;
  step: number | null;
  kind: DistributionKind;
  valueType: DistributionValueType | null;
  unit: string | null;
  content: { categories?: { label: string; value: number }[]; edges?: number[]; values?: number[] };
  contentDigest: string;
  timestamp: string;
  createdAt: string;
}

// stepはbigintで、pgは文字列で返す。2^53までの整数はfloat8でそのまま数として届く。
const DISTRIBUTION_COLUMNS = `id,project_id,run_id,dataset_version_id,key,step::float8 AS step,kind,
  value_type,unit,content,content_digest,timestamp,created_at`;

function contentOf(row: DistributionRow): DistributionContent {
  if (row.kind === 'categorical')
    return {
      kind: 'categorical',
      valueType: row.valueType ?? 'amount',
      categories: row.content.categories ?? [],
    };
  return { kind: 'histogram', edges: row.content.edges ?? [], values: row.content.values ?? [] };
}

function storedContentOf(content: DistributionContent): string {
  return JSON.stringify(
    content.kind === 'categorical'
      ? { categories: content.categories }
      : { edges: content.edges, values: content.values },
  );
}

function toStoredDistribution(row: DistributionRow): StoredDistribution {
  return {
    distribution: {
      ...contentOf(row),
      id: row.id,
      projectId: row.projectId,
      key: row.key,
      unit: row.unit,
      source: row.runId
        ? { kind: 'run', runId: row.runId, step: row.step! }
        : { kind: 'dataset_version', datasetVersionId: row.datasetVersionId! },
      timestamp: row.timestamp,
      createdAt: row.createdAt,
    },
    contentDigest: row.contentDigest,
  };
}

function toSourceRecord(row: DistributionRow): SourceDistributionRecord {
  return {
    sourceId: (row.runId ?? row.datasetVersionId)!,
    step: row.step,
    timestamp: row.timestamp,
    unit: row.unit,
    content: contentOf(row),
  };
}

function ownerColumns(owner: DistributionOwner): { runId: string | null; datasetVersionId: string | null } {
  return 'runId' in owner
    ? { runId: owner.runId, datasetVersionId: null }
    : { runId: null, datasetVersionId: owner.datasetVersionId };
}

export async function insertDistributions(
  connection: Connection,
  insert: { owner: DistributionOwner; createdBy: string; items: readonly DistributionInsert[] },
): Promise<void> {
  const { runId, datasetVersionId } = ownerColumns(insert.owner);
  const column = <T>(read: (item: DistributionInsert) => T) => insert.items.map(read);
  await connection.query(
    `INSERT INTO distributions(project_id,run_id,dataset_version_id,key,step,kind,value_type,unit,
      content,content_digest,timestamp,created_by)
    SELECT $1,$2,$3,item.key,item.step,item.kind,item.value_type,item.unit,item.content::jsonb,
      item.content_digest,COALESCE(item.timestamp,now()),$4
    FROM unnest($5::text[],$6::bigint[],$7::text[],$8::text[],$9::text[],$10::text[],$11::text[],
      $12::timestamptz[]) AS item(key,step,kind,value_type,unit,content,content_digest,timestamp)`,
    [
      insert.owner.projectId,
      runId,
      datasetVersionId,
      insert.createdBy,
      column((item) => item.key),
      column((item) => item.step),
      column((item) => item.content.kind),
      column((item) => (item.content.kind === 'categorical' ? item.content.valueType : null)),
      column((item) => item.unit),
      column((item) => storedContentOf(item.content)),
      column((item) => item.contentDigest),
      column((item) => item.timestamp),
    ],
  );
}

/** Runの、指定した(key, step)の記録。 */
export async function findRunDistributionsAt(
  connection: Connection,
  request: { runId: string; keySteps: readonly { key: string; step: number }[] },
): Promise<StoredDistribution[]> {
  const found = await rows<DistributionRow>(
    connection,
    `SELECT ${DISTRIBUTION_COLUMNS} FROM distributions
    WHERE run_id=$1 AND (key,step) IN (SELECT * FROM unnest($2::text[],$3::bigint[]))`,
    [
      request.runId,
      request.keySteps.map((item) => item.key),
      request.keySteps.map((item) => item.step),
    ],
  );
  return found.map(toStoredDistribution);
}

/** DatasetVersionの、指定したkeyの記録。 */
export async function findDatasetVersionDistributionsOfKeys(
  connection: Connection,
  request: { datasetVersionId: string; keys: readonly string[] },
): Promise<StoredDistribution[]> {
  const found = await rows<DistributionRow>(
    connection,
    `SELECT ${DISTRIBUTION_COLUMNS} FROM distributions WHERE dataset_version_id=$1 AND key=ANY($2::text[])`,
    [request.datasetVersionId, request.keys],
  );
  return found.map(toStoredDistribution);
}

/** DatasetVersionのすべての記録（key順）。 */
export async function listDatasetVersionDistributions(
  connection: Connection,
  version: { projectId: string; datasetVersionId: string },
): Promise<Distribution[]> {
  const found = await rows<DistributionRow>(
    connection,
    `SELECT ${DISTRIBUTION_COLUMNS} FROM distributions WHERE project_id=$1 AND dataset_version_id=$2
    ORDER BY key`,
    [version.projectId, version.datasetVersionId],
  );
  return found.map((row) => toStoredDistribution(row).distribution);
}

export async function findDatasetVersionDistribution(
  connection: Connection,
  reference: { projectId: string; datasetVersionId: string; id: string },
): Promise<Distribution | undefined> {
  const found = await first<DistributionRow>(
    connection,
    `SELECT ${DISTRIBUTION_COLUMNS} FROM distributions
    WHERE project_id=$1 AND dataset_version_id=$2 AND id=$3`,
    [reference.projectId, reference.datasetVersionId, reference.id],
  );
  return found && toStoredDistribution(found).distribution;
}

export async function deleteDistribution(
  connection: Connection,
  reference: { projectId: string; id: string },
): Promise<void> {
  await connection.query('DELETE FROM distributions WHERE project_id=$1 AND id=$2', [
    reference.projectId,
    reference.id,
  ]);
}

/**
 * 対象の記録をkeyと種類ごとにまとめる（key順）。単位は最新の記録（記録した時刻の新しいもの）の
 * もの、maxStepはRunの記録の最大のstep（DatasetVersionだけならnull）。
 */
export async function listDistributionKeySummaries(
  connection: Connection,
  sources: { runIds: readonly string[] } | { datasetVersionIds: readonly string[] },
): Promise<DistributionKeySummary[]> {
  const [column, ids] =
    'runIds' in sources
      ? ['run_id', sources.runIds]
      : ['dataset_version_id', sources.datasetVersionIds];
  return rows<DistributionKeySummary>(
    connection,
    `SELECT key,kind,
      (array_agg(unit ORDER BY timestamp DESC,created_at DESC,id DESC))[1] AS unit,
      (array_agg(value_type ORDER BY timestamp DESC,created_at DESC,id DESC))[1] AS value_type,
      count(DISTINCT ${column})::int AS source_count,
      max(step)::float8 AS max_step
    FROM distributions WHERE ${column}=ANY($1::uuid[])
    GROUP BY key,kind ORDER BY key,kind`,
    [ids],
  );
}

/**
 * 各Runのそのkeyの記録。`step`を省けば各Runの最大のstep、指定すればそのstepのもの。
 * Runごとに一意索引(run_id, key, step)を逆向きに1行だけ引く。stepの多いRun（15分おきの記録など）
 * でも、読む行はRunの数だけで済む。
 */
export async function findLatestRunDistributionsOfKey(
  connection: Connection,
  request: { runIds: readonly string[]; key: string; step?: number },
): Promise<SourceDistributionRecord[]> {
  const { runIds, key, step } = request;
  const [stepCondition, parameters] =
    step === undefined
      ? ['', [runIds, key]]
      : ['AND distributions.step=$3', [runIds, key, step]];
  // ORDER BYは列名を修飾する。修飾しないと出力の列（step::float8）で並べ、索引の順を使えない。
  const found = await rows<DistributionRow>(
    connection,
    `SELECT latest.* FROM unnest($1::uuid[]) AS target(run_id)
    CROSS JOIN LATERAL (
      SELECT ${DISTRIBUTION_COLUMNS} FROM distributions
      WHERE distributions.run_id=target.run_id AND distributions.key=$2 ${stepCondition}
      ORDER BY distributions.step DESC LIMIT 1
    ) AS latest`,
    parameters,
  );
  return found.map(toSourceRecord);
}

export async function findDatasetVersionDistributionsOfKey(
  connection: Connection,
  request: { datasetVersionIds: readonly string[]; key: string },
): Promise<SourceDistributionRecord[]> {
  const found = await rows<DistributionRow>(
    connection,
    `SELECT ${DISTRIBUTION_COLUMNS} FROM distributions WHERE dataset_version_id=ANY($1::uuid[]) AND key=$2`,
    [request.datasetVersionIds, request.key],
  );
  return found.map(toSourceRecord);
}

/** Runのそのkeyとその種類の記録のstep（step順）。 */
export async function listRunDistributionSteps(
  connection: Connection,
  request: { runId: string; key: string; kind: DistributionKind },
): Promise<number[]> {
  const found = await rows<{ step: number }>(
    connection,
    'SELECT step::float8 AS step FROM distributions WHERE run_id=$1 AND key=$2 AND kind=$3 ORDER BY step',
    [request.runId, request.key, request.kind],
  );
  return found.map((row) => row.step);
}

/** Runのそのkeyの、指定したstepの記録（step順）。 */
export async function findRunDistributionsAtSteps(
  connection: Connection,
  request: { runId: string; key: string; steps: readonly number[] },
): Promise<SourceDistributionRecord[]> {
  const found = await rows<DistributionRow>(
    connection,
    `SELECT ${DISTRIBUTION_COLUMNS} FROM distributions WHERE run_id=$1 AND key=$2 AND step=ANY($3::bigint[])
    ORDER BY step`,
    [request.runId, request.key, request.steps],
  );
  return found.map(toSourceRecord);
}
