import { Hono } from 'hono';
import { datasetVersionStatisticsUpdateSchema } from '../domain/datasetVersionStatisticsValidation.js';
import { datasetVersionLocation, jsonBody, principal, type ApiEnvironment } from '../http/request.js';
import { requestMetadata } from '../http/requestMetadata.js';
import type { DatasetVersionStatisticsService } from '../services/datasetVersionStatisticsService.js';

// /api/projectsに置く。登録済みのバージョンに記録した数（ファイル数・合計バイト数・長さ）を直す。
export function datasetVersionStatisticsRoutes(
  statistics: DatasetVersionStatisticsService,
): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();
  routes.patch('/:p/datasets/:id/versions/:v/statistics', async (context) =>
    context.json(
      await statistics.set(
        principal(context),
        {
          location: datasetVersionLocation(context),
          input: await jsonBody(context, datasetVersionStatisticsUpdateSchema),
        },
        requestMetadata(context),
      ),
    ),
  );
  return routes;
}
