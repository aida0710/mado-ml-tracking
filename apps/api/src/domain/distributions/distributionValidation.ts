import {
  DISTRIBUTION_HISTORY_DEFAULT_STEPS,
  DISTRIBUTION_HISTORY_MAX_STEPS,
  DISTRIBUTION_KEY_MAX_LENGTH,
  DISTRIBUTION_MAX_ITEMS_PER_REQUEST,
  DISTRIBUTION_QUERY_MAX_SOURCES,
} from '@mmt/contracts';
import { z } from 'zod';
import { runSearchSchema } from '../../routes/runSearchRoutes.js';
import { groupBySchema } from '../metricSeries/metricSeriesValidation.js';
import { stepSchema, uniqueLowercaseIdsSchema } from '../validation.js';
import {
  DISTRIBUTION_KEY_CHARACTERS_MESSAGE,
  hasAllowedDistributionKeyCharacters,
} from './distributionKeyCharacters.js';

// 要求の形だけをここで確かめ、違反は422 invalid_request。上限・値の範囲などの中身の規則は
// distributionInputRules.tsが422 distribution_invalidで返し、どの項目のどの欄かを伝える。

/**
 * 推移の折れ線は最初と最後のstepを必ず含めるので、2つより少なくは間引けない。
 */
const DISTRIBUTION_HISTORY_MIN_STEPS = 2;

const distributionValueTypeSchema = z.enum(['amount', 'score']);
const commonInputFields = {
  key: z.string(),
  unit: z.string().nullable().optional(),
};
const categoricalInputSchema = z.strictObject({
  ...commonInputFields,
  kind: z.literal('categorical'),
  valueType: distributionValueTypeSchema.optional(),
  categories: z.array(z.strictObject({ label: z.string(), value: z.number() })),
});
const histogramInputSchema = z.strictObject({
  ...commonInputFields,
  kind: z.literal('histogram'),
  edges: z.array(z.number()),
  values: z.array(z.number()),
});
const distributionInputSchema = z.discriminatedUnion('kind', [
  categoricalInputSchema,
  histogramInputSchema,
]);
const runFields = { step: stepSchema, timestamp: z.iso.datetime({ offset: true }).optional() };
const runDistributionInputSchema = z.discriminatedUnion('kind', [
  categoricalInputSchema.extend(runFields),
  histogramInputSchema.extend(runFields),
]);
const itemsOf = <T extends z.ZodType>(item: T) =>
  z.array(item).min(1).max(DISTRIBUTION_MAX_ITEMS_PER_REQUEST);

export const runDistributionCreateSchema = z.strictObject({
  items: itemsOf(runDistributionInputSchema),
});
export const datasetVersionDistributionCreateSchema = z.strictObject({
  items: itemsOf(distributionInputSchema),
});

const sourceSelectionFields = {
  runIds: uniqueLowercaseIdsSchema(DISTRIBUTION_QUERY_MAX_SOURCES).optional(),
  // 条件に合うRunをすべて読むので、ページ送りの条件は使わない。
  search: runSearchSchema.omit({ limit: true, cursor: true }).optional(),
  datasetVersionIds: uniqueLowercaseIdsSchema(DISTRIBUTION_QUERY_MAX_SOURCES).optional(),
};
const hasExactlyOneSource = (selection: {
  runIds?: unknown;
  search?: unknown;
  datasetVersionIds?: unknown;
}) =>
  [selection.runIds, selection.search, selection.datasetVersionIds].filter(
    (source) => source !== undefined,
  ).length === 1;
const EXACTLY_ONE_SOURCE = 'exactly one of runIds, search and datasetVersionIds is required';

export const distributionSourceSelectionSchema = z
  .strictObject(sourceSelectionFields)
  .refine(hasExactlyOneSource, EXACTLY_ONE_SOURCE);

/** 読み取りとパネルのkey。記録のkeyと同じ規則で、違反は422 invalid_request。 */
export const distributionKeySchema = z
  .string()
  .min(1)
  .max(DISTRIBUTION_KEY_MAX_LENGTH)
  .refine(hasAllowedDistributionKeyCharacters, DISTRIBUTION_KEY_CHARACTERS_MESSAGE);

export const distributionQueryRequestSchema = z
  .strictObject({
    ...sourceSelectionFields,
    key: distributionKeySchema,
    step: stepSchema.optional(),
    combine: z.enum(['none', 'sum', 'mean']),
    groupBy: groupBySchema.optional(),
  })
  .refine(hasExactlyOneSource, EXACTLY_ONE_SOURCE)
  .refine(
    (query) => query.groupBy === undefined || query.combine !== 'none',
    'groupBy is allowed only when combine is sum or mean',
  )
  .refine(
    (query) =>
      query.datasetVersionIds === undefined ||
      (query.step === undefined && query.groupBy === undefined),
    'step and groupBy apply only to runs',
  );

export const distributionHistoryQuerySchema = z.strictObject({
  key: distributionKeySchema,
  maxSteps: z.coerce
    .number()
    .int()
    .min(DISTRIBUTION_HISTORY_MIN_STEPS)
    .max(DISTRIBUTION_HISTORY_MAX_STEPS)
    .default(DISTRIBUTION_HISTORY_DEFAULT_STEPS),
});

export type DistributionInputShape = z.infer<typeof distributionInputSchema>;
export type RunDistributionInputShape = z.infer<typeof runDistributionInputSchema>;
export type RunDistributionCreateInput = z.infer<typeof runDistributionCreateSchema>;
export type DatasetVersionDistributionCreateInput = z.infer<
  typeof datasetVersionDistributionCreateSchema
>;
export type DistributionSourceSelectionInput = z.infer<typeof distributionSourceSelectionSchema>;
export type DistributionQueryInput = z.infer<typeof distributionQueryRequestSchema>;
export type DistributionHistoryQuery = z.infer<typeof distributionHistoryQuerySchema>;
