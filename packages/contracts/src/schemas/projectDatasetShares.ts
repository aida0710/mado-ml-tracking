import { z } from 'zod';
import type {
  DatasetFileNameMatch,
  DatasetFileNameMatches,
  ProjectDatasetShare,
  ProjectDatasetShares,
} from '../projectDatasetShares.js';
import { idSchema, timestampSchema } from './primitives.js';
import { namedContractSchema } from './schemaRegistry.js';
import type { Expect, MutuallyAssignable } from './typeAssertions.js';

export const projectDatasetShareSchema = namedContractSchema(
  'ProjectDatasetShare',
  z.strictObject({
    projectId: idSchema,
    projectName: z.string(),
    sharedWithProjectId: idSchema,
    sharedWithProjectName: z.string(),
    createdBy: idSchema,
    createdAt: timestampSchema,
  }),
);
export const projectDatasetSharesSchema = namedContractSchema(
  'ProjectDatasetShares',
  z.strictObject({
    sharedWith: z.array(projectDatasetShareSchema),
    sharedFrom: z.array(projectDatasetShareSchema),
  }),
);
export const datasetFileNameMatchSchema = namedContractSchema(
  'DatasetFileNameMatch',
  z.strictObject({
    fileName: z.string(),
    path: z.string(),
    uri: z.string().nullable(),
    projectId: idSchema,
    datasetId: idSchema,
    datasetNamespace: z.string(),
    datasetName: z.string(),
    datasetVersionId: idSchema,
    version: z.string(),
  }),
);
export const datasetFileNameMatchesSchema = namedContractSchema(
  'DatasetFileNameMatches',
  z.strictObject({ items: z.array(datasetFileNameMatchSchema), truncated: z.boolean() }),
);

type _ProjectDatasetShare = Expect<
  MutuallyAssignable<z.infer<typeof projectDatasetShareSchema>, ProjectDatasetShare>
>;
type _ProjectDatasetShares = Expect<
  MutuallyAssignable<z.infer<typeof projectDatasetSharesSchema>, ProjectDatasetShares>
>;
type _DatasetFileNameMatch = Expect<
  MutuallyAssignable<z.infer<typeof datasetFileNameMatchSchema>, DatasetFileNameMatch>
>;
type _DatasetFileNameMatches = Expect<
  MutuallyAssignable<z.infer<typeof datasetFileNameMatchesSchema>, DatasetFileNameMatches>
>;
