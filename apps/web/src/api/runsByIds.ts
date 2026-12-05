import type { Run } from '@mmt/contracts';
import { trackingApi } from './tracking';
import { RUN_SEARCH_MAX_LIMIT, runIdFilters } from '../lib/reportBlocks';

/**
 * 列挙したidのRunを、Runの一覧と同じ概要で読む（idの多いときは検索を分ける）。`runIds`の順を
 * 保つ。削除されたRunや見えないRunは単に抜ける。
 */
export async function runsByIds(projectId: string, runIds: readonly string[], signal: AbortSignal): Promise<Run[]> {
  const pages = await Promise.all(
    runIdFilters(runIds).map((filter) =>
      trackingApi.searchRuns(projectId, { filter, limit: RUN_SEARCH_MAX_LIMIT }, signal),
    ),
  );
  const byId = new Map(pages.flatMap((page) => page.items).map((run) => [run.id, run]));
  return runIds.flatMap((runId) => byId.get(runId) ?? []);
}
