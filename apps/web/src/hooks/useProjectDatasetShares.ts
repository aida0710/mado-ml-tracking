import { projectDatasetSharesApi } from '../api/projectDatasetShares';
import { useQuery } from './useQuery';

/** Projectのデータセットの共有と、Project adminができる変更。 */
export function useProjectDatasetShares(projectId: string) {
  const shares = useQuery({ key: `${projectId}:dataset-shares`, load: (signal) =>
    projectDatasetSharesApi.list(projectId, signal),
  });
  return {
    shares,
    share: (sharedWithProjectId: string) => projectDatasetSharesApi.share(projectId, sharedWithProjectId),
    unshare: (sharedWithProjectId: string) =>
      projectDatasetSharesApi.unshare(projectId, sharedWithProjectId),
  };
}
