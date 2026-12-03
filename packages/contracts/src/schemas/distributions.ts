import { z } from 'zod';
import type {
  CombinedDistributionContent,
  Distribution,
  DistributionContent,
  DistributionHistory,
  DistributionKeyList,
  DistributionKeySummary,
  DistributionList,
  DistributionQueryResult,
  DistributionSource,
} from '../distributions.js';
import { idSchema, timestampSchema } from './primitives.js';
import { namedContractSchema } from './schemaRegistry.js';
import type { Expect, MutuallyAssignable } from './typeAssertions.js';

// 応答のスキーマ。要求の検証（上限・値の範囲）はAPIのdomainにある。
const distributionKindSchema = z.enum(['categorical', 'histogram']);
const distributionValueTypeSchema = z.enum(['amount', 'score']);
const distributionCategorySchema = z.strictObject({ label: z.string(), value: z.number() });

const categoricalContentSchema = z.strictObject({
  kind: z.literal('categorical'),
  valueType: distributionValueTypeSchema,
  categories: z.array(distributionCategorySchema),
});
const histogramContentSchema = z.strictObject({
  kind: z.literal('histogram'),
  edges: z.array(z.number()),
  values: z.array(z.number()),
});
export const distributionContentSchema = namedContractSchema(
  'DistributionContent',
  z.discriminatedUnion('kind', [categoricalContentSchema, histogramContentSchema]),
);

export const distributionSourceSchema = namedContractSchema(
  'DistributionSource',
  z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('run'), runId: idSchema, step: z.number().int() }),
    z.strictObject({ kind: z.literal('dataset_version'), datasetVersionId: idSchema }),
  ]),
);

const distributionRecordFields = {
  id: idSchema,
  projectId: idSchema,
  key: z.string(),
  unit: z.string().nullable(),
  source: distributionSourceSchema,
  timestamp: timestampSchema,
  createdAt: timestampSchema,
};
export const distributionSchema = namedContractSchema(
  'Distribution',
  z.discriminatedUnion('kind', [
    categoricalContentSchema.extend(distributionRecordFields),
    histogramContentSchema.extend(distributionRecordFields),
  ]),
);
export const distributionListSchema = namedContractSchema(
  'DistributionList',
  z.strictObject({ items: z.array(distributionSchema) }),
);

export const distributionKeySummarySchema = namedContractSchema(
  'DistributionKeySummary',
  z.strictObject({
    key: z.string(),
    kind: distributionKindSchema,
    unit: z.string().nullable(),
    valueType: distributionValueTypeSchema.nullable(),
    sourceCount: z.number().int(),
    maxStep: z.number().int().nullable(),
  }),
);
export const distributionKeyListSchema = namedContractSchema(
  'DistributionKeyList',
  z.strictObject({ items: z.array(distributionKeySummarySchema) }),
);

export const combinedDistributionContentSchema = namedContractSchema(
  'CombinedDistributionContent',
  z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('categorical'),
      valueType: distributionValueTypeSchema,
      categories: z.array(
        z.strictObject({ label: z.string(), value: z.number(), sourceCount: z.number().int() }),
      ),
    }),
    z.strictObject({
      kind: z.literal('histogram'),
      edges: z.array(z.number()),
      values: z.array(z.number()),
      sourceCount: z.number().int(),
    }),
  ]),
);

export const distributionQueryResultSchema = namedContractSchema(
  'DistributionQueryResult',
  z.strictObject({
    key: z.string(),
    kind: distributionKindSchema.nullable(),
    unit: z.string().nullable(),
    unitsDiffer: z.boolean(),
    sources: z.array(
      z.strictObject({
        sourceId: idSchema,
        step: z.number().int().nullable(),
        timestamp: timestampSchema,
        content: distributionContentSchema,
      }),
    ),
    groups: z.array(
      z.strictObject({
        groupKey: z.string(),
        label: z.string(),
        sourceIds: z.array(idSchema),
        content: combinedDistributionContentSchema,
      }),
    ),
    excluded: z.array(
      z.strictObject({
        sourceId: idSchema,
        reason: z.enum(['missing', 'kind_mismatch', 'value_type_mismatch', 'edges_mismatch']),
      }),
    ),
  }),
);

export const distributionHistorySchema = namedContractSchema(
  'DistributionHistory',
  z.strictObject({
    key: z.string(),
    kind: distributionKindSchema.nullable(),
    unit: z.string().nullable(),
    points: z.array(
      z.strictObject({
        step: z.number().int(),
        timestamp: timestampSchema,
        content: distributionContentSchema,
      }),
    ),
    sampled: z.boolean(),
    totalSteps: z.number().int(),
  }),
);

type _DistributionContent = Expect<
  MutuallyAssignable<z.infer<typeof distributionContentSchema>, DistributionContent>
>;
type _DistributionSource = Expect<
  MutuallyAssignable<z.infer<typeof distributionSourceSchema>, DistributionSource>
>;
type _Distribution = Expect<MutuallyAssignable<z.infer<typeof distributionSchema>, Distribution>>;
type _DistributionList = Expect<
  MutuallyAssignable<z.infer<typeof distributionListSchema>, DistributionList>
>;
type _DistributionKeySummary = Expect<
  MutuallyAssignable<z.infer<typeof distributionKeySummarySchema>, DistributionKeySummary>
>;
type _DistributionKeyList = Expect<
  MutuallyAssignable<z.infer<typeof distributionKeyListSchema>, DistributionKeyList>
>;
type _CombinedDistributionContent = Expect<
  MutuallyAssignable<
    z.infer<typeof combinedDistributionContentSchema>,
    CombinedDistributionContent
  >
>;
type _DistributionQueryResult = Expect<
  MutuallyAssignable<z.infer<typeof distributionQueryResultSchema>, DistributionQueryResult>
>;
type _DistributionHistory = Expect<
  MutuallyAssignable<z.infer<typeof distributionHistorySchema>, DistributionHistory>
>;
