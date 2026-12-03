import { Hono } from 'hono';
import {
  datasetVersionDistributionCreateSchema,
  distributionHistoryQuerySchema,
  distributionQueryRequestSchema,
  distributionSourceSelectionSchema,
  runDistributionCreateSchema,
} from '../domain/distributions/distributionValidation.js';
import {
  jsonBody,
  parse,
  principal,
  uuidParam,
  type ApiContext,
  type ApiEnvironment,
} from '../http/request.js';
import { requestMetadata } from '../http/requestMetadata.js';
import type { DistributionReadService } from '../services/distributionReadService.js';
import type { DistributionRecordService } from '../services/distributionRecordService.js';

function datasetVersionLocation(context: ApiContext) {
  return {
    projectId: uuidParam(context, 'p'),
    datasetId: uuidParam(context, 'id'),
    versionId: uuidParam(context, 'v'),
  };
}

function runReference(context: ApiContext) {
  return { projectId: uuidParam(context, 'p'), runId: uuidParam(context, 'r') };
}

export function distributionRoutes(services: {
  records: DistributionRecordService;
  reads: DistributionReadService;
}): Hono<ApiEnvironment> {
  const { records, reads } = services;
  const routes = new Hono<ApiEnvironment>();
  routes.post('/:p/runs/:r/distributions', async (context) =>
    context.json(
      {
        items: await records.recordForRun(
          principal(context),
          runReference(context),
          await jsonBody(context, runDistributionCreateSchema),
        ),
      },
      201,
    ),
  );
  routes.get('/:p/runs/:r/distributions/history', async (context) =>
    context.json(
      await reads.history(
        principal(context),
        runReference(context),
        parse(distributionHistoryQuerySchema, context.req.query()),
      ),
    ),
  );
  routes.post('/:p/datasets/:id/versions/:v/distributions', async (context) =>
    context.json(
      {
        items: await records.recordForDatasetVersion(
          principal(context),
          datasetVersionLocation(context),
          await jsonBody(context, datasetVersionDistributionCreateSchema),
        ),
      },
      201,
    ),
  );
  routes.get('/:p/datasets/:id/versions/:v/distributions', async (context) =>
    context.json(
      await reads.listForDatasetVersion(principal(context), datasetVersionLocation(context)),
    ),
  );
  routes.delete('/:p/datasets/:id/versions/:v/distributions/:distributionId', async (context) => {
    await records.deleteFromDatasetVersion(
      principal(context),
      { ...datasetVersionLocation(context), distributionId: uuidParam(context, 'distributionId') },
      requestMetadata(context),
    );
    return context.body(null, 204);
  });
  routes.post('/:p/distributions/keys', async (context) =>
    context.json(
      await reads.keys(
        principal(context),
        uuidParam(context, 'p'),
        await jsonBody(context, distributionSourceSelectionSchema),
      ),
    ),
  );
  routes.post('/:p/distributions/query', async (context) =>
    context.json(
      await reads.query(
        principal(context),
        uuidParam(context, 'p'),
        await jsonBody(context, distributionQueryRequestSchema),
      ),
    ),
  );
  return routes;
}
