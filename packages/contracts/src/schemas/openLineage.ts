import { z } from 'zod';
import type { OpenLineageIngestResult } from '../openLineage.js';
import { idSchema, runStatusSchema } from './primitives.js';
import { namedContractSchema } from './schemaRegistry.js';
import type { Expect, MutuallyAssignable } from './typeAssertions.js';

export const openLineageIngestResultSchema = namedContractSchema(
  'OpenLineageIngestResult',
  z.strictObject({
    runId: idSchema,
    runCreated: z.boolean(),
    runStatus: runStatusSchema,
    inputDatasetVersionIds: z.array(idSchema),
    outputDatasetVersionIds: z.array(idSchema),
  }),
);

type _OpenLineageIngestResult = Expect<
  MutuallyAssignable<z.infer<typeof openLineageIngestResultSchema>, OpenLineageIngestResult>
>;
