import type { Run } from '@mmt/contracts';
import { trackingApi } from '../api/tracking';
import { useQuery, type QueryState } from './useQuery';
import { useSettledValue } from './useSettledValue';

// 候補は名前で絞り込んで選ぶので、1回に並べるのは検索の1ページで足りる。
const COMPARISON_RUN_CANDIDATE_LIMIT = 50;
// 名前を打つ手が止まってから探す。1文字ごとに検索を送らない。
const NAME_SETTLE_MS = 300;

/**
 * 比較に足せるRun。比べているRunと同じ実験（分からなければProject全体）から名前で探し、比べて
 * いるRunは除く。新しく作ったRunから並ぶ（検索の既定の順）。
 */
export function useComparisonRunCandidates({
  projectId,
  experimentIds,
  comparedRunIds,
  name,
}: {
  projectId: string;
  /** 空ならProject全体から探す。 */
  experimentIds: readonly string[];
  comparedRunIds: readonly string[];
  name: string;
}): QueryState<Run[]> & { isSettling: boolean } {
  const { settled: settledName, isSettling } = useSettledValue(name.trim(), NAME_SETTLE_MS);
  const experimentKey = [...experimentIds].sort().join(',');
  const candidates = useQuery({
    key: `${projectId}:comparison-run-candidates:${experimentKey}:${settledName}`,
    load: async (signal) => {
      const page = await trackingApi.searchRuns(
        projectId,
        {
          ...(experimentIds.length ? { experimentIds: [...experimentIds] } : {}),
          ...(settledName ? { name: settledName } : {}),
          limit: COMPARISON_RUN_CANDIDATE_LIMIT,
        },
        signal,
      );
      return page.items;
    },
  });
  const value = candidates.value?.filter((run) => !comparedRunIds.includes(run.id));
  return { ...candidates, value, isSettling };
}
