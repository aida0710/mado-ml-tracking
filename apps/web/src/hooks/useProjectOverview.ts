import { registryApi } from '../api/registry';
import { reportsApi } from '../api/reports';
import { trackingApi } from '../api/tracking';
import {
  OVERVIEW_LIST_SIZE,
  RUNNING_RUN_SEARCH,
  recentlyFailedRunSearch,
} from '../lib/projectOverview';
import { EXECUTION_POLL_MS, useQuery } from './useQuery';

/**
 * 概要の画面の4つの一覧と、Experimentの名前。実行中のRunはRunの一覧と同じ間隔で読み直し続ける。
 * 失敗したRunは、動いているRunがあるあいだだけ読み直す（失敗は動いているRunから生まれる）。
 * モデルバージョンとレポートは、開いたときと［再読み込み］で読む。
 */
export function useProjectOverview(projectId: string) {
  const experiments = useQuery({
    key: `${projectId}:experiments`,
    load: (signal) => trackingApi.experiments(projectId, signal),
  });
  const runningRuns = useQuery({
    key: `${projectId}:overview:running-runs`,
    load: async (signal) =>
      (await trackingApi.searchRuns(projectId, RUNNING_RUN_SEARCH, signal)).items,
    pollMs: EXECUTION_POLL_MS,
  });
  const failedRuns = useQuery({
    key: `${projectId}:overview:failed-runs`,
    // 範囲の始まりは読むたびに今の時刻から決める。keyに入れると、時刻が進むたびに別の問い合わせになる。
    load: async (signal) =>
      (await trackingApi.searchRuns(projectId, recentlyFailedRunSearch(Date.now()), signal)).items,
    pollMs: runningRuns.value?.length ? EXECUTION_POLL_MS : undefined,
  });
  const modelVersions = useQuery({
    key: `${projectId}:overview:model-versions`,
    load: (signal) => registryApi.recentModelVersions(projectId, OVERVIEW_LIST_SIZE, signal),
  });
  const reports = useQuery({
    key: `${projectId}:overview:reports`,
    load: async (signal) =>
      (await reportsApi.list(projectId, { includeArchived: false, limit: OVERVIEW_LIST_SIZE, signal }))
        .items,
  });
  function reload() {
    experiments.reload();
    runningRuns.reload();
    failedRuns.reload();
    modelVersions.reload();
    reports.reload();
  }
  return { experiments, runningRuns, failedRuns, modelVersions, reports, reload };
}
