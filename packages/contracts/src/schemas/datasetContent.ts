import { z } from 'zod';
import type {
  DatasetReferenceFile,
  DatasetReferenceFilePage,
  DatasetVersionFile,
  DatasetVersionFilePage,
} from '../datasetContent.js';
import { idSchema } from './primitives.js';
import { namedContractSchema } from './schemaRegistry.js';
import type { Expect, MutuallyAssignable } from './typeAssertions.js';

export const datasetVersionFileSchema = namedContractSchema(
  'DatasetVersionFile',
  z.strictObject({
    path: z.string(),
    artifactId: idSchema,
    size: z.number().int(),
    sha256: z.string(),
    mimeType: z.string(),
  }),
);
export const datasetVersionFilePageSchema = namedContractSchema(
  'DatasetVersionFilePage',
  z.strictObject({ items: z.array(datasetVersionFileSchema), nextCursor: z.string().optional() }),
);
export const datasetReferenceFileSchema = namedContractSchema(
  'DatasetReferenceFile',
  z.strictObject({
    path: z.string(),
    size: z.number().int(),
    sha256: z.string(),
    uri: z.string().nullable(),
  }),
);
export const datasetReferenceFilePageSchema = namedContractSchema(
  'DatasetReferenceFilePage',
  z.strictObject({ items: z.array(datasetReferenceFileSchema), nextCursor: z.string().optional() }),
);

type _DatasetVersionFile = Expect<
  MutuallyAssignable<z.infer<typeof datasetVersionFileSchema>, DatasetVersionFile>
>;
type _DatasetVersionFilePage = Expect<
  MutuallyAssignable<z.infer<typeof datasetVersionFilePageSchema>, DatasetVersionFilePage>
>;
type _DatasetReferenceFile = Expect<
  MutuallyAssignable<z.infer<typeof datasetReferenceFileSchema>, DatasetReferenceFile>
>;
type _DatasetReferenceFilePage = Expect<
  MutuallyAssignable<z.infer<typeof datasetReferenceFilePageSchema>, DatasetReferenceFilePage>
>;
