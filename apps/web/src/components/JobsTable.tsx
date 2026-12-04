import { useLocale } from '../i18n/useLocale';
import { Link } from 'react-router-dom';
import type { ComputeTarget, Hook, JobListItem } from '@mmt/contracts';
import { ResponsiveTable, type ResponsiveTableColumn } from './ResponsiveTable';
import { JobStatusBadges } from './JobStatusBadges';
import { JobOrigin } from './JobOrigin';
import { hasOriginDetails } from '../lib/jobOrigin';
import { formatDate } from '../lib/format';
import { jobGpuSummary, shortId } from '../lib/jobDisplay';
import { text } from '../i18n/catalog';
import { useComputerNames } from '../hooks/useComputerNames';

/** siteのJobが動く場所。報告されたら、runnerのホストとスケジューラーのjob IDを示す。 */
function JobLocation({ job }: { job: Pick<JobListItem, 'runnerHost' | 'schedulerJobId'> }) {
  useLocale();
  if (!job.runnerHost && !job.schedulerJobId) return null;
  return (
    <>
      {job.runnerHost && <small className="mono">{job.runnerHost}</small>}
      {job.schedulerJobId && (
        <small title={text.schedulerJobId}>
          <span className="muted">{text.schedulerJobIdShort} </span>
          <span className="mono">{job.schedulerJobId}</span>
        </small>
      )}
    </>
  );
}

// Jobを選んで詳細を横に出している間は、一覧の幅が狭いので、どのJobかと状態・日時だけを残す。
const COMPACT_COLUMN_KEYS: readonly string[] = ['job', 'status', 'created'];

/**
 * ProjectのJob。1行に、どのRunのJobか、状態、Task、起動元と作成者、実行先（コンピュータ、GPU、
 * siteの動く場所）、作成日時を出す。停止・再実行などの操作と細かい項目は、行を選んで開く詳細に
 * 置く。`compact`では詳細を横に並べるため、列を減らす。
 */
export function JobsTable({
  jobs,
  targets,
  hooks,
  projectId,
  selectedId,
  compact,
  resumedRunIds,
  empty,
  onSelectJob,
  onSelectArray,
}: {
  jobs: JobListItem[];
  targets: ComputeTarget[];
  hooks: Hook[];
  projectId: string;
  selectedId: string;
  compact: boolean;
  resumedRunIds: ReadonlySet<string> | undefined;
  /** 行が無いときの文。 */
  empty: string;
  onSelectJob: (jobId: string) => void;
  onSelectArray: (arrayGroupId: string) => void;
}) {
  useLocale();
  const computerName = useComputerNames(targets);
  const columns: ResponsiveTableColumn<JobListItem>[] = [
    {
      key: 'job',
      priority: 'primary',
      header: text.jobColumn,
      className: 'job-run-cell',
      render: (job) => (
        <span className="job-cell-lines">
          <button
            className="link-button"
            title={job.id}
            aria-current={job.id === selectedId ? 'true' : undefined}
            onClick={() => onSelectJob(job.id)}
          >
            {job.runName}
          </button>
          <small className="muted">
            {text[job.runKind]} · <span className="mono">{shortId(job.id)}</span>
          </small>
          {resumedRunIds?.has(job.runId) && (
            <span
              className="status-badge status-info resumed-run-badge"
              title={text.checkpointResumedBadgeHint}
            >
              {text.checkpointResumedBadge}
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'status',
      priority: 'primary',
      header: text.status,
      render: (job) => <JobStatusBadges job={job} />,
    },
    {
      key: 'task',
      priority: 'secondary',
      header: text.task,
      render: (job) =>
        job.taskId ? (
          <Link to={`/projects/${projectId}/tasks?id=${job.taskId}`}>
            {job.taskName ?? shortId(job.taskId)}
          </Link>
        ) : (
          '—'
        ),
    },
    {
      key: 'origin',
      priority: 'secondary',
      header: text.jobOrigin,
      render: (job) => {
        const createdBy = job.createdByName ?? shortId(job.createdBy);
        if (!hasOriginDetails(job)) return createdBy;
        return (
          <span className="job-cell-lines">
            <JobOrigin
              job={job}
              projectId={projectId}
              hooks={hooks}
              onSelectJob={onSelectJob}
              onSelectArray={onSelectArray}
            />
            <small className="muted">{createdBy}</small>
          </span>
        );
      },
    },
    {
      key: 'target',
      priority: 'secondary',
      header: text.jobTarget,
      render: (job) => (
        <span className="job-cell-lines">
          <span>{computerName(job.targetId)}</span>
          <small className="muted">{jobGpuSummary(job)}</small>
          <JobLocation job={job} />
        </span>
      ),
    },
    {
      key: 'created',
      priority: 'secondary',
      header: text.created,
      className: 'nowrap job-created-cell',
      render: (job) => formatDate(job.createdAt),
    },
  ];
  return (
    <ResponsiveTable
      rows={jobs}
      rowKey={(job) => job.id}
      selectedKey={selectedId}
      empty={empty}
      onRowClick={(job) => onSelectJob(job.id)}
      columns={
        compact ? columns.filter((column) => COMPACT_COLUMN_KEYS.includes(column.key)) : columns
      }
    />
  );
}
