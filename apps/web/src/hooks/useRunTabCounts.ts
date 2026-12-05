import { isTrainingRunKind, type Run } from '@mmt/contracts';
import { distributionsApi } from '../api/distributions';
import { executionApi } from '../api/execution';
import { runMediaApi } from '../api/runMedia';
import { trackingApi } from '../api/tracking';
import { trainingApi } from '../api/training';
import { distributionKeyNames } from '../lib/distributionKeys';
import type { RunDetailTab } from '../lib/runDetailTabs';
import { isTerminalRun } from '../lib/runOutputRegistrationState';
import { artifactFileCount, metricTabCounts, trainingDataConfigurationCount } from '../lib/runTabCounts';
import { useQuery } from './useQuery';

/**
 * 記録の続くRunで件数を読み直す間隔。件数はタブを選ぶ目安なので、開いているタブの中身
 * （EXECUTION_POLL_MS）ほど早く追わず、6つの読み込みの負荷を抑える。
 */
export const RUN_TAB_COUNT_POLL_MS = 15_000;
// ログは件数（totalCount）だけが要るので、行は最新の1行だけ受け取る。
const LOG_COUNT_TAIL_LINES = 1;

export type RunTabCounts = Partial<Record<RunDetailTab, number>>;

/**
 * Runの詳細のタブに出す件数。読み込み中か読めなかったタブはundefinedで、件数を出さない
 * （0と出して空に見せない）。実行スナップショットはRunに1つあるか無いかなので1か0、詳細は
 * 件数を持たない。Runを読み込むまで（`run`がundefined）は何も読まない。
 */
export function useRunTabCounts(run: Run | undefined): { counts: RunTabCounts; reload: () => void } {
  const projectId = run?.projectId ?? '';
  const runId = run?.id ?? '';
  const pollMs = run && !isTerminalRun(run) ? RUN_TAB_COUNT_POLL_MS : undefined;
  const keyOf = (name: string) => (run ? `${projectId}:run:${runId}:tab-count:${name}` : null);
  const distributionKeys = useQuery({
    key: keyOf('distributions'),
    load: async (signal) =>
      distributionKeyNames((await distributionsApi.keys(projectId, { runIds: [runId] }, signal)).items).length,
    pollMs,
  });
  const media = useQuery({
    key: keyOf('media'),
    load: async (signal) => (await runMediaApi.keys(projectId, runId, signal)).length,
    pollMs,
  });
  const artifacts = useQuery({
    key: keyOf('artifacts'),
    load: async (signal) => artifactFileCount(await trackingApi.runArtifactTree(projectId, runId, '', signal)),
    pollMs,
  });
  const checkpoints = useQuery({
    key: keyOf('checkpoints'),
    load: async (signal) =>
      (await executionApi.listRunCheckpoints(projectId, runId, { includeHidden: false }, signal)).items.length,
    pollMs,
  });
  const trainingData = useQuery({
    key: run && isTrainingRunKind(run.kind) ? keyOf('training-data') : null,
    load: async (signal) => trainingDataConfigurationCount(await trainingApi.stages(projectId, runId, signal)),
    pollMs,
  });
  const logs = useQuery({
    key: keyOf('logs'),
    load: async (signal) =>
      (await trackingApi.logs(projectId, runId, { tail: LOG_COUNT_TAIL_LINES, signal })).totalCount,
    pollMs,
  });
  if (!run) return { counts: {}, reload: () => {} };
  const metrics = metricTabCounts(run.latestMetrics, distributionKeys.value);
  return {
    counts: {
      metrics: metrics.metrics,
      media: media.value,
      artifacts: artifacts.value,
      checkpoints: checkpoints.value,
      trainingData: trainingData.value,
      systemMetrics: metrics.systemMetrics,
      logs: logs.value,
      executionSnapshot: run.executionSnapshot ? 1 : 0,
    },
    reload: () => {
      for (const query of [distributionKeys, media, artifacts, checkpoints, trainingData, logs]) query.reload();
    },
  };
}
