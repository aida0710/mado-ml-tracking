import type { Run } from '@mmt/contracts';
import { metricSeriesApi } from '../api/metricSeries';
import { chunkMetricKeys } from '../lib/chartPanelRequests';
import { isTerminalRun } from '../lib/runOutputRegistrationState';
import { lastStepsOfSeries } from '../lib/runLatestMetrics';
import { EXECUTION_POLL_MS, useQuery } from './useQuery';

// 1つのバケットにまとめると、そのstepが系列の最後のstepになる。値は平均なので使わない。
const LAST_STEP_SERIES_POINTS = 1;

/**
 * Runのメトリクスごとの最後のstep。latestMetricsは値だけを持つので、系列を1点に間引いて読む。
 * 記録が続いている間は、値と同じ間隔で読み直す。
 */
export function useRunLatestMetricSteps(run: Run, metricKeys: readonly string[]) {
  return useQuery({
    key: metricKeys.length ? `${run.projectId}:run:${run.id}:latest-metric-steps:${metricKeys.join('\n')}` : null,
    load: async (signal) => {
      const responses = await Promise.all(
        chunkMetricKeys(metricKeys).map((keys) =>
          metricSeriesApi.series(
            run.projectId,
            { runIds: [run.id], keys, xAxis: { kind: 'step' }, maxPoints: LAST_STEP_SERIES_POINTS },
            signal,
          ),
        ),
      );
      return lastStepsOfSeries(responses.flatMap((response) => response.series));
    },
    pollMs: isTerminalRun(run) ? undefined : EXECUTION_POLL_MS,
  });
}
