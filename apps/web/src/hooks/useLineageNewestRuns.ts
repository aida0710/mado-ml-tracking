import { trackingApi } from '../api/tracking';
import { useQuery } from './useQuery';

// 図の起点を探すときに見る新しいRunの数。つながりの無いRun（記録だけのもの）が続いても、
// たいていこの中につながったRunがある。1回の検索で済む大きさ。
const NEWEST_RUN_LOOKUP_LIMIT = 50;

/**
 * Projectの新しいRunのid（新しい順。検索の既定の並び）。Lineageの図を開いたときに寄せる起点を
 * 選ぶのに使う。`enabled`がfalseのとき（特定の項目に絞った図）は読まない。
 */
export function useLineageNewestRuns(projectId: string, enabled: boolean) {
  return useQuery({
    key: enabled ? `${projectId}:lineage-newest-runs` : null,
    load: async (signal) =>
      (await trackingApi.searchRuns(projectId, { limit: NEWEST_RUN_LOOKUP_LIMIT }, signal)).items.map(
        (run) => run.id,
      ),
  });
}
