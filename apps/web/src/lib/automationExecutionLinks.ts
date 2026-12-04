import type { ModelAutomationExecution } from '@mmt/contracts';
import { automationSkipReason, type AutomationSkipReason } from './automationSkipReason';

// 学習のRunが原因で止まった・待っている実行。そのときだけ学習のRunへのリンクを出す。ほかの行では
// バージョンの画面の［生成元Run］から同じRunを開ける。
const SOURCE_RUN_SKIP_REASONS: readonly AutomationSkipReason[] = [
  'source_run_unsuccessful',
  'source_run_timeout',
];

/** 実行の行に学習のRunへのリンクを出すときは、そのRunのid。 */
export function sourceRunLinkId(
  execution: Pick<ModelAutomationExecution, 'status' | 'error' | 'sourceRunId'>,
): string | null {
  if (!execution.sourceRunId) return null;
  if (execution.status === 'pending') return execution.sourceRunId;
  const skipReason = automationSkipReason(execution);
  return skipReason && SOURCE_RUN_SKIP_REASONS.includes(skipReason) ? execution.sourceRunId : null;
}

/**
 * 実行の行に上流のRunへのリンクを出すときは、そのRunのid。上流の実行が同じ表に出ていれば、その行の
 * ［Run］から開けるので出さない。ルールの絞り込みやページ送りで上流の行が表に無いときだけ出す。
 */
export function upstreamRunLinkId(
  execution: Pick<ModelAutomationExecution, 'triggerRunId'>,
  shownExecutions: readonly Pick<ModelAutomationExecution, 'runId'>[],
): string | null {
  const { triggerRunId } = execution;
  if (!triggerRunId) return null;
  return shownExecutions.some((shown) => shown.runId === triggerRunId) ? null : triggerRunId;
}
