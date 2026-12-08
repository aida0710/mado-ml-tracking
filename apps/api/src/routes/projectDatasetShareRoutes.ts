import { Hono } from 'hono';
import {
  datasetFileNameLookupSchema,
  datasetVersionLocationLookupSchema,
} from '../domain/projectDatasetShareValidation.js';
import { jsonBody, principal, uuidParam, type ApiContext, type ApiEnvironment } from '../http/request.js';
import { requestMetadata } from '../http/requestMetadata.js';
import type { DatasetFileNameService } from '../services/datasetFileNameService.js';
import type { DatasetVersionLocationService } from '../services/datasetVersionLocationService.js';
import type { ProjectDatasetShareService } from '../services/projectDatasetShareService.js';

function shareTarget(context: ApiContext) {
  return {
    projectId: uuidParam(context, 'p'),
    sharedWithProjectId: uuidParam(context, 'sharedWithProjectId'),
  };
}

/** Projectの間のデータセットの共有と、共有元を含めたバージョンの検索（ファイルの名前、置き場所）。 */
export function projectDatasetShareRoutes({
  shares,
  fileNames,
  locations,
}: {
  shares: ProjectDatasetShareService;
  fileNames: DatasetFileNameService;
  locations: DatasetVersionLocationService;
}): Hono<ApiEnvironment> {
  const routes = new Hono<ApiEnvironment>();
  routes.get('/:p/dataset-shares', async (context) =>
    context.json(await shares.list(principal(context), uuidParam(context, 'p'))),
  );
  routes.put('/:p/dataset-shares/:sharedWithProjectId', async (context) =>
    context.json(
      await shares.share(principal(context), shareTarget(context), requestMetadata(context)),
    ),
  );
  routes.delete('/:p/dataset-shares/:sharedWithProjectId', async (context) => {
    await shares.unshare(principal(context), shareTarget(context), requestMetadata(context));
    return context.body(null, 204);
  });
  routes.post('/:p/dataset-versions/files-by-name', async (context) => {
    const lookup = await jsonBody(context, datasetFileNameLookupSchema);
    return context.json(
      await fileNames.find(principal(context), {
        projectId: uuidParam(context, 'p'),
        fileNames: lookup.fileNames,
      }),
    );
  });
  routes.post('/:p/dataset-versions/by-location', async (context) => {
    const lookup = await jsonBody(context, datasetVersionLocationLookupSchema);
    return context.json(
      await locations.find(principal(context), { projectId: uuidParam(context, 'p'), uri: lookup.uri }),
    );
  });
  return routes;
}
