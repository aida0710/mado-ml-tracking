import { RUN_COMPARISON_MAX_RUNS, RUN_COMPARISON_MIN_RUNS } from '@mmt/contracts';

// 比較の画面でRunを足す・外す。比べるRunの件数はAPIの上限と下限（RUN_COMPARISON_MIN_RUNS〜
// RUN_COMPARISON_MAX_RUNS）の中に保つ。

/** 外すと比べられる件数を下回るなら、そのRunは外せない。 */
export const canRemoveComparedRun = (comparedCount: number) => comparedCount > RUN_COMPARISON_MIN_RUNS;

/** あと何件のRunを足せるか。 */
export const remainingComparisonSlots = (comparedCount: number) =>
  Math.max(0, RUN_COMPARISON_MAX_RUNS - comparedCount);

/** 1つのRunを外したrunIds。外すと下限を下回るときは、元のまま返す。 */
export function withoutComparedRun(runIds: readonly string[], runId: string): string[] {
  if (!canRemoveComparedRun(runIds.length)) return [...runIds];
  return runIds.filter((comparedRunId) => comparedRunId !== runId);
}

/** 選んだRunを後ろに足したrunIds。比べているRunは足さず、上限を超える分は捨てる。 */
export function withComparedRuns(runIds: readonly string[], addedRunIds: readonly string[]): string[] {
  const added = addedRunIds.filter((runId) => !runIds.includes(runId));
  return [...runIds, ...new Set(added)].slice(0, Math.max(runIds.length, RUN_COMPARISON_MAX_RUNS));
}
