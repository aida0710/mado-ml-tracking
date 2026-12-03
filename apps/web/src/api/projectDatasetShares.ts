import { requestJson } from '@mado/design-system/http';
import { projectDatasetSharesSchema } from '@mmt/contracts/schemas';
import { z } from 'zod';
import { encodeId, projectPath } from './http';

const sharePath = (projectId: string, sharedWithProjectId: string) =>
  `${projectPath(projectId)}/dataset-shares/${encodeId(sharedWithProjectId)}`;

export const projectDatasetSharesApi = {
  list: (projectId: string, signal?: AbortSignal) =>
    requestJson(`${projectPath(projectId)}/dataset-shares`, {
      schema: projectDatasetSharesSchema,
      init: { signal },
    }),
  share: (projectId: string, sharedWithProjectId: string) =>
    requestJson(sharePath(projectId, sharedWithProjectId), {
      schema: projectDatasetSharesSchema,
      init: { method: 'PUT' },
    }),
  unshare: (projectId: string, sharedWithProjectId: string) =>
    requestJson(sharePath(projectId, sharedWithProjectId), {
      schema: z.undefined(),
      init: { method: 'DELETE' },
    }),
};
