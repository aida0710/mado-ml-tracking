import { z } from 'zod';
import type {
  CodeVersionDetail,
  ModelFamilySummary,
  RecentModelVersion,
  RuleMetricKeys,
} from '../registryLookups.js';
import { codeSchema, codeVersionSchema } from './registry.js';
import { timestampSchema } from './primitives.js';
import { namedContractSchema } from './schemaRegistry.js';
import type { Expect, MutuallyAssignable } from './typeAssertions.js';

export const modelFamilySummarySchema = namedContractSchema(
  'ModelFamilySummary',
  z.strictObject({
    name: z.string(),
    modelCount: z.number().int(),
    codeVersionCount: z.number().int(),
  }),
);
export const recentModelVersionSchema = namedContractSchema(
  'RecentModelVersion',
  z.strictObject({
    id: z.string(),
    modelId: z.string(),
    modelName: z.string(),
    version: z.string(),
    family: z.string(),
    aliases: z.array(z.string()),
    createdAt: timestampSchema,
  }),
);
export const codeVersionDetailSchema = namedContractSchema(
  'CodeVersionDetail',
  z.strictObject({
    code: codeSchema,
    version: codeVersionSchema,
  }),
);
export const ruleMetricKeysSchema = namedContractSchema(
  'RuleMetricKeys',
  z.strictObject({
    items: z.array(z.string()),
    source: z.enum(['rule_runs', 'code_version_runs', 'none']),
  }),
);

type _ModelFamilySummary = Expect<
  MutuallyAssignable<z.infer<typeof modelFamilySummarySchema>, ModelFamilySummary>
>;
type _RecentModelVersion = Expect<
  MutuallyAssignable<z.infer<typeof recentModelVersionSchema>, RecentModelVersion>
>;
type _CodeVersionDetail = Expect<
  MutuallyAssignable<z.infer<typeof codeVersionDetailSchema>, CodeVersionDetail>
>;
type _RuleMetricKeys = Expect<MutuallyAssignable<z.infer<typeof ruleMetricKeysSchema>, RuleMetricKeys>>;
