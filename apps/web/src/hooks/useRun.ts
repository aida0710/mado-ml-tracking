import type { Run } from '@mmt/contracts';
import { trackingApi } from '../api/tracking';
import { useQuery, type QueryState } from './useQuery';

/** 1つのRun。名前を出す場所が同じkeyで読むので、同じRunは1回だけ読み込む。 */
export function useRun(projectId: string, runId: string): QueryState<Run> {
  return useQuery({
    key: `${projectId}:run:${runId}`,
    load: (signal) => trackingApi.run(projectId, runId, signal),
  });
}
