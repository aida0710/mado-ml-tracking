import { Link } from 'react-router-dom';
import type { JobListItem } from '@mmt/contracts';
import { isResumableStatus } from '../lib/checkpointResume';
import { isActiveJob } from '../lib/jobDisplay';
import { isResumableWorkflowStepJob } from '../lib/workflowExecutionState';
import { workflowPath } from '../lib/workflowPath';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

export type JobAction = 'cancel' | 'retry' | 'resumeLatest';

/**
 * 選んだJobの停止・再実行・checkpointからの再開。操作できない人には、ボタンの代わりに理由を文で
 * 示す（ツールチップはタッチやキーボードでは読めない）。
 */
export function JobActions({
  job,
  projectId,
  canControl,
  onAction,
}: {
  job: JobListItem;
  projectId: string;
  /** ログイン中の利用者がこのJobを停止・再実行できるか（lib/permissionsのcanControlJob）。 */
  canControl: boolean;
  onAction: (action: JobAction) => void;
}) {
  useLocale();
  if (!canControl) return <p className="muted job-control-reason">{text.jobControlOwnerOnly}</p>;
  if (isActiveJob(job))
    return (
      <button className="button small" disabled={job.cancelRequested} onClick={() => onAction('cancel')}>
        {text.cancelJob}
      </button>
    );
  // ワークフローのステップは、その実行を再開してやり直す（Jobそのものの再実行はAPIが断る）。
  // 失敗か取り消しなら再開へ、そうでなければ実行を開くだけ。
  if (job.workflowExecution)
    return (
      <Link className="button small" to={workflowPath(projectId, job.workflowExecution)}>
        {isResumableWorkflowStepJob(job) ? text.workflowResumeFromJob : text.workflowOpen}
      </Link>
    );
  return (
    <>
      <button className="button small" onClick={() => onAction('retry')}>
        {text.retryJob}
      </button>
      {isResumableStatus(job.status) && job.hasResumeCheckpoint && !job.sweepEarlyStopped && (
        <button className="button small" onClick={() => onAction('resumeLatest')}>
          {text.checkpointResumeLatest}
        </button>
      )}
    </>
  );
}
