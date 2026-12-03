import { Hono } from 'hono';
import { openLineageRunEventSchema } from '../domain/openLineageEvent.js';
import { jsonBody, principal, uuidParam, type ApiEnvironment } from '../http/request.js';
import { requestMetadata } from '../http/requestMetadata.js';
import type { OpenLineageService } from '../services/openLineageService.js';

/**
 * OpenLineageのクライアントはurlに`api/v1/lineage`を足して送る。Projectの
 * `/api/projects/:p/openlineage/`をurlにすれば、クライアントの既定の設定のまま届く。
 */
export function openLineageRoutes(openLineage: OpenLineageService): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();
  routes.post('/:p/openlineage/api/v1/lineage', async (context) => {
    const event = await jsonBody(context, openLineageRunEventSchema);
    const result = await openLineage.ingest(
      principal(context),
      { projectId: uuidParam(context, 'p'), event },
      requestMetadata(context),
    );
    return context.json(result, result.runCreated ? 201 : 200);
  });
  return routes;
}
