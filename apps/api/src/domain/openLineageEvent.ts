import type { DatasetReferenceFileInput, JsonObject, RunStatus } from '@mmt/contracts';
import { MAX_DATASET_VERSION_FILES, OPENLINEAGE_MAX_DATASETS_PER_EVENT } from '@mmt/contracts';
import { z } from 'zod';
import { datasetFilePathSchema } from './datasetContentValidation.js';
import {
  datasetVersionStatisticsFields,
  type DatasetVersionStatisticsInput,
} from './datasetVersionStatisticsValidation.js';
import { jsonObjectSchema, nameSchema, uuidSchema } from './validation.js';

/**
 * OpenLineageのRunEvent（https://openlineage.io/spec/2-0-2/OpenLineage.json）のうち、MMTが読む所。
 * 送り手は仕様の他の項目やfacetも付けるので、知らない項目は捨てずに通す（looseObject）。
 */

const timestampSchema = z.iso.datetime({ offset: true });

/**
 * MMTのデータセットのバージョンに要るuriとdigestは標準のfacetに無いので、カスタムのfacetで受け取る。
 * 名前の前置き`mmt_`は、OpenLineageのカスタムfacetの決まり（送り手の名前を前に付ける）に従う。
 */
export const MMT_DATASET_VERSION_FACET = 'mmt_datasetVersion';
/** Runのパラメータ（処理の設定）も標準のfacetに無いので、カスタムのrun facetで受け取る。 */
export const MMT_RUN_FACET = 'mmt_run';

const datasetVersionFacetSchema = z.looseObject({ datasetVersion: nameSchema });
// 参照のバージョンの中のファイル。uriはそのファイルを置いた場所で、digestの対象にしない。
const referenceFileSchema = z.strictObject({
  path: datasetFilePathSchema,
  size: z.number().int().nonnegative(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  uri: z.string().min(1).max(4000).optional(),
});
// fileCount・totalSize・durationSecondsは、nativeのバージョンの作成と同じ決まりで記録する。送り直しでは、
// 一覧を持たないバージョンの数を直す（作業中に増えていくバージョンを、定期的に送って追いかける）。
const mmtDatasetVersionFacetSchema = z.looseObject({
  uri: z.string().min(1).max(4000),
  digest: z.string().min(1).max(1000),
  metadata: z.record(z.string().max(200), z.json()).default({}),
  files: z.array(referenceFileSchema).max(MAX_DATASET_VERSION_FILES).optional(),
  dataCatalogStorageConnectionId: z.string().min(1).max(512).optional(),
  ...datasetVersionStatisticsFields,
});
const mmtRunFacetSchema = z.looseObject({ parameters: jsonObjectSchema.default({}) });
const schemaFacetSchema = z.looseObject({
  fields: z.array(z.looseObject({ name: z.string(), type: z.string().optional() })),
});
const documentationFacetSchema = z.looseObject({ description: z.string().max(4000) });

const datasetSchema = z.looseObject({
  namespace: nameSchema,
  name: nameSchema,
  facets: z
    .looseObject({
      version: datasetVersionFacetSchema.optional(),
      [MMT_DATASET_VERSION_FACET]: mmtDatasetVersionFacetSchema.optional(),
      schema: schemaFacetSchema.optional(),
      documentation: documentationFacetSchema.optional(),
    })
    .default({}),
});

export const openLineageRunEventSchema = z.looseObject({
  eventType: z.enum(['START', 'RUNNING', 'COMPLETE', 'ABORT', 'FAIL', 'OTHER']),
  eventTime: timestampSchema,
  producer: z.string().min(1).max(4000),
  schemaURL: z.string().min(1).max(4000),
  run: z.looseObject({
    runId: uuidSchema,
    facets: z
      .looseObject({
        nominalTime: z
          .looseObject({
            nominalStartTime: timestampSchema,
            nominalEndTime: timestampSchema.optional(),
          })
          .optional(),
        errorMessage: z.looseObject({ message: z.string() }).optional(),
        [MMT_RUN_FACET]: mmtRunFacetSchema.optional(),
      })
      .default({}),
  }),
  job: z.looseObject({ namespace: nameSchema, name: nameSchema }),
  inputs: z.array(datasetSchema).max(OPENLINEAGE_MAX_DATASETS_PER_EVENT).default([]),
  outputs: z
    .array(datasetSchema)
    .max(OPENLINEAGE_MAX_DATASETS_PER_EVENT)
    .default([])
    // 1つのトランザクションで入れるので、イベント全体のファイル数も1つのバージョンの上限までにする。
    .refine(
      (outputs) =>
        outputs.reduce(
          (total, output) => total + (output.facets[MMT_DATASET_VERSION_FACET]?.files?.length ?? 0),
          0,
        ) <= MAX_DATASET_VERSION_FILES,
      `the outputs of one event can list at most ${MAX_DATASET_VERSION_FILES} files in total`,
    ),
});

export type OpenLineageRunEvent = z.infer<typeof openLineageRunEventSchema>;
export type OpenLineageDataset = z.infer<typeof datasetSchema>;
export type OpenLineageEventType = OpenLineageRunEvent['eventType'];

/** 終わりを表すイベントと、そのときのRunの状態。RUNNINGとOTHERは状態を変えない。 */
const TERMINAL_STATUS_BY_EVENT: Partial<Record<OpenLineageEventType, RunStatus>> = {
  COMPLETE: 'finished',
  FAIL: 'failed',
  ABORT: 'canceled',
};

export function terminalStatusOf(eventType: OpenLineageEventType): RunStatus | undefined {
  return TERMINAL_STATUS_BY_EVENT[eventType];
}

/**
 * OpenLineageのJobは「namespaceの中の名前」なので、Experimentの名前にも両方を入れる。
 * 同じ名前のJobが別のnamespaceにあっても混ざらない。
 */
export function experimentNameOf(job: OpenLineageRunEvent['job']): string {
  return `${job.namespace}/${job.name}`;
}

// Runの名前の上限（nameSchemaと同じ）。
const RUN_NAME_MAX_LENGTH = 200;

// その時差の0時ちょうど（日ごとの処理）。秒の小数はあってもなくてもよい。
const MIDNIGHT_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.0+)?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * 予定の時刻（nominalTime）があれば名前に入れ、同じJobの日ごとのRunを一覧で見分けられるようにする。
 * 0時ちょうどなら日付だけにする。Lineageのカードは長い名前の中ほどを省くので、時刻まで入れると
 * 日付が見えなくなる。
 */
export function runNameOf(event: OpenLineageRunEvent): string {
  const nominalStart = event.run.facets.nominalTime?.nominalStartTime;
  if (!nominalStart) return event.job.name.slice(0, RUN_NAME_MAX_LENGTH);
  const label = MIDNIGHT_TIMESTAMP.exec(nominalStart)?.[1] ?? nominalStart;
  return `${event.job.name} ${label}`.slice(0, RUN_NAME_MAX_LENGTH);
}

/** 処理の設定。`mmt_run`のfacetが無ければ空。 */
export function runParametersOf(event: OpenLineageRunEvent): JsonObject {
  return (event.run.facets[MMT_RUN_FACET]?.parameters ?? {}) as JsonObject;
}

/** どのJobのRunかをtagに残す。MMTのExperimentの名前だけからは、namespaceとnameの境目が分からない。 */
export function runTagsOf(event: OpenLineageRunEvent): Record<string, string> {
  return {
    'openlineage.job.namespace': event.job.namespace,
    'openlineage.job.name': event.job.name,
    'openlineage.producer': event.producer,
  };
}

/** バージョンのラベル。名前の決まっていないバージョンは結び付けられないので、無ければundefined。 */
export function datasetVersionLabelOf(dataset: OpenLineageDataset): string | undefined {
  return dataset.facets.version?.datasetVersion;
}

/** 出力のバージョンとして保存する中身。uriとdigestが無ければ作れない。 */
export interface OpenLineageOutputVersion {
  version: string;
  uri: string;
  digest: string;
  files: DatasetReferenceFileInput[] | undefined;
  dataCatalogStorageConnectionId: string | undefined;
  statistics: DatasetVersionStatisticsInput;
  schema: JsonObject;
  metadata: JsonObject;
  description: string;
}

export function outputVersionOf(
  dataset: OpenLineageDataset,
  event: Pick<OpenLineageRunEvent, 'producer' | 'eventTime'>,
): OpenLineageOutputVersion | undefined {
  const version = datasetVersionLabelOf(dataset);
  const content = dataset.facets[MMT_DATASET_VERSION_FACET];
  if (!version || !content) return undefined;
  const fields = dataset.facets.schema?.fields;
  return {
    version,
    uri: content.uri,
    digest: content.digest,
    files: content.files,
    dataCatalogStorageConnectionId: content.dataCatalogStorageConnectionId,
    statistics: {
      fileCount: content.fileCount,
      totalSize: content.totalSize,
      durationSeconds: content.durationSeconds,
    },
    schema: fields ? ({ fields } as JsonObject) : {},
    metadata: {
      ...(content.metadata as JsonObject),
      openlineage: { producer: event.producer, eventTime: event.eventTime },
    },
    description: dataset.facets.documentation?.description ?? '',
  };
}
