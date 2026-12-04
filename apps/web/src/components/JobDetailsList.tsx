import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ComputeTarget, Hook, JobListItem } from '@mmt/contracts';
import { DetailsList } from './JsonDetails';
import { JobStatusBadges } from './JobStatusBadges';
import { JobOrigin } from './JobOrigin';
import { SiteJobShellVersion } from './SiteJobShellVersion';
import { useComputerNames } from '../hooks/useComputerNames';
import { formatClockDuration } from '../lib/clockDuration';
import { hasOriginDetails } from '../lib/jobOrigin';
import { formatDate, formatDateTimeSeconds } from '../lib/format';
import {
  formatAutoRetries,
  jobAttemptLabel,
  jobGpuSummary,
  jobPhaseText,
  shortId,
} from '../lib/jobDisplay';
import { isSiteTarget } from '../lib/siteExecutionInput';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { jobEndReasonLabels, jobOriginKindLabels } from '../i18n/jobs';

type Entry = [string, ReactNode];

/** Jobのsiteの項目。ssh/localのJobにはどれも無い。 */
function siteEntries(job: JobListItem): Entry[] {
  return [
    [text.jobPhase, jobPhaseText(job, true)],
    [text.walltimeShort, formatClockDuration(job.walltimeSeconds) || text.walltimeUnset],
    [text.schedulerJobId, job.schedulerJobId && <span className="mono">{job.schedulerJobId}</span>],
    [text.jobSubmittedAt, job.submittedAt && formatDate(job.submittedAt)],
    [text.runnerHost, job.runnerHost && <span className="mono">{job.runnerHost}</span>],
    [
      text.jobSiteJobShell,
      job.siteJobShellId && (
        <SiteJobShellVersion targetId={job.targetId} jobShellId={job.siteJobShellId} />
      ),
    ],
    [text.jobAutoRetry, formatAutoRetries(job)],
  ];
}

/** 子Jobを作るドライバーのJobと、ほかのJobから作られたJobの項目。 */
function chainEntries(job: JobListItem): Entry[] {
  const entries: Entry[] = [];
  if (job.chainDepth > 0) entries.push([text.jobChainDepth, job.chainDepth]);
  if (job.allowChildJobs) entries.push([text.jobAllowChildJobs, text.enabled]);
  return entries;
}

/**
 * Jobsの画面で選んだJobの項目。一覧の行に出すもの（Run、Task、起動元、作成者、実行先）も
 * ここにすべて出す。一覧はJobを選ぶと列を減らすため。
 */
export function JobDetailsList({
  job,
  targets,
  target,
  hooks,
  projectId,
  onSelectJob,
  onSelectArray,
}: {
  job: JobListItem;
  /** 一覧と同じ、Projectで使えるコンピュータ。名前を引く。 */
  targets: ComputeTarget[];
  target: ComputeTarget | undefined;
  hooks: Hook[];
  projectId: string;
  onSelectJob: (jobId: string) => void;
  onSelectArray: (arrayGroupId: string) => void;
}) {
  useLocale();
  const computerName = useComputerNames(targets);
  return (
    <DetailsList
      entries={[
        [text.jobColumn, <span className="mono">{job.id}</span>],
        [
          text.jobRunColumn,
          <>
            <Link to={`/projects/${projectId}/runs/${job.runId}`} title={job.runId}>
              {job.runName}
            </Link>{' '}
            <small className="muted">{text[job.runKind]}</small>
          </>,
        ],
        [text.status, <JobStatusBadges job={job} />],
        ...(job.endReason
          ? ([[text.jobEndReason, jobEndReasonLabels[job.endReason]]] satisfies Entry[])
          : []),
        [
          text.task,
          job.taskId && (
            <Link to={`/projects/${projectId}/tasks?id=${job.taskId}`}>
              {job.taskName ?? shortId(job.taskId)}
            </Link>
          ),
        ],
        [
          text.jobOrigin,
          hasOriginDetails(job) ? (
            <span className="job-cell-lines">
              <JobOrigin
                job={job}
                projectId={projectId}
                hooks={hooks}
                onSelectJob={onSelectJob}
                onSelectArray={onSelectArray}
              />
            </span>
          ) : (
            jobOriginKindLabels.manual
          ),
        ],
        [text.jobCreatedBy, job.createdByName ?? <span className="mono">{job.createdBy}</span>],
        [text.jobTarget, computerName(job.targetId)],
        [text.gpuIds, <span className="mono">{jobGpuSummary(job)}</span>],
        // コンピュータを読み込む前でも、phaseがあればsiteのJobだと分かる。
        ...(isSiteTarget(target) || Boolean(job.phase) ? siteEntries(job) : []),
        ...chainEntries(job),
        [text.attempt, jobAttemptLabel(job)],
        [text.created, formatDate(job.createdAt)],
        [text.heartbeat, formatDateTimeSeconds(job.heartbeatAt)],
        [text.exitCode, job.exitCode],
        [text.jobError, job.error],
      ]}
    />
  );
}
