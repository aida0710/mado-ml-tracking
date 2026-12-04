import { forwardRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import type { ComputeTargetDetails, Hook, JobListItem, User, WorkerPresence } from '@mmt/contracts';
import { trackingApi } from '../api/tracking';
import { EXECUTION_POLL_MS, useQuery } from '../hooks/useQuery';
import { useRunLogs } from '../hooks/useRunLogs';
import { Resource } from './Feedback';
import { JobActions, type JobAction } from './JobActions';
import { JobDetailsList } from './JobDetailsList';
import { WaitingJobNotice } from './ManualSubmissionNotice';
import { QueuedJobWaitNotice } from './QueuedJobWaitNotice';
import { RunExecutionSnapshot } from './RunExecutionSnapshot';
import { RunLogs } from './RunLogs';
import { isActiveJob } from '../lib/jobDisplay';
import { isWaitingManualSubmission, manualSiteOwnership } from '../lib/manualSubmission';
import { queuedJobWait } from '../lib/queuedJobWait';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

interface JobDetailProps {
  job: JobListItem;
  projectId: string;
  targets: ComputeTargetDetails[];
  hooks: Hook[];
  /** Projectのworker。読み込むまでは、どのJobにもworkerがいないとは言わない。 */
  workers: WorkerPresence[] | undefined;
  user: User;
  canControl: boolean;
  /** 手動投入を待つJobに添える、投入用のtokenを発行するボタン。 */
  submitTokenButton: ReactNode;
  onAction: (action: JobAction) => void;
  onClose: () => void;
  onSelectJob: (jobId: string) => void;
  onSelectArray: (arrayGroupId: string) => void;
}

/**
 * Jobsの画面で選んだJob。見出しのすぐ下に操作を置き、待っている理由、項目、ログ、実行snapshotの
 * 順に並べる。見出しは選んだときにフォーカスを受け取る（`ref`）。
 */
export const JobDetail = forwardRef<HTMLHeadingElement, JobDetailProps>(function JobDetail(
  {
    job,
    projectId,
    targets,
    hooks,
    workers,
    user,
    canControl,
    submitTokenButton,
    onAction,
    onClose,
    onSelectJob,
    onSelectArray,
  },
  headingRef,
) {
  useLocale();
  const run = useQuery({
    key: `${projectId}:job-run:${job.runId}`,
    load: (signal) => trackingApi.run(projectId, job.runId, signal),
    pollMs: EXECUTION_POLL_MS,
  });
  const artifacts = useQuery({
    key: `${projectId}:job-artifacts:${job.runId}`,
    load: (signal) => trackingApi.artifacts(projectId, job.runId, signal),
    pollMs: EXECUTION_POLL_MS,
  });
  const logs = useRunLogs({
    projectId,
    run: { id: job.runId },
    enabled: true,
    isLive: isActiveJob(job),
  });
  const target = targets.find((item) => item.id === job.targetId);
  return (
    <section className="job-detail" aria-labelledby="job-detail-heading">
      <div className="job-detail-heading">
        <h2 id="job-detail-heading" ref={headingRef} tabIndex={-1}>
          {job.runName}
        </h2>
        <button type="button" className="button small" onClick={onClose}>
          <X size={14} />
          {text.jobDetailClose}
        </button>
      </div>
      <div className="job-detail-actions">
        <JobActions job={job} projectId={projectId} canControl={canControl} onAction={onAction} />
        <Link className="button small" to={`/projects/${projectId}/runs/${job.runId}`}>
          {text.jobOpenRun}
        </Link>
      </div>
      {workers && (
        <QueuedJobWaitNotice wait={queuedJobWait(job, target, workers)} target={target} />
      )}
      <JobDetailsList
        job={job}
        targets={targets}
        target={target}
        hooks={hooks}
        projectId={projectId}
        onSelectJob={onSelectJob}
        onSelectArray={onSelectArray}
      />
      {isWaitingManualSubmission(job) && (
        <WaitingJobNotice
          targetId={job.targetId}
          ownership={manualSiteOwnership(target, user)}
          isRequester={run.value?.createdBy === user.id}
          tokenButton={submitTokenButton}
        />
      )}
      {/* ログは長い実行snapshotより前に置く。失敗したJobを開くのはログを見るためだから。 */}
      <h3>{text.logs}</h3>
      <RunLogs logs={logs} />
      <Resource query={run}>
        {(runValue) => (
          <Resource query={artifacts}>
            {(artifactItems) => (
              <RunExecutionSnapshot run={runValue} artifacts={artifactItems} taskName={job.taskName} />
            )}
          </Resource>
        )}
      </Resource>
    </section>
  );
});
