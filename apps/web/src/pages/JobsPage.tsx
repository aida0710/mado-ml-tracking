import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Play, RefreshCw } from 'lucide-react';
import { narrowerThan } from '@mado/design-system/layout';
import { useMediaQuery } from '@mado/design-system/react';
import { TOKEN_PURPOSE_SCOPES, type ComputeTarget, type JobListItem } from '@mmt/contracts';
import { executionApi } from '../api/execution';
import { hooksApi } from '../api/hooks';
import { useAuth } from '../hooks/useAuth';
import { useComputerNames } from '../hooks/useComputerNames';
import { useProject } from '../hooks/useProject';
import { useProjectTargets } from '../hooks/useProjectTargets';
import { useProjectWorkers } from '../hooks/useProjectWorkers';
import { EXECUTION_POLL_MS, useQuery } from '../hooks/useQuery';
import { PageHeader } from '../components/PageHeader';
import { ListFilterBar, ListFilterSearch, ListFilterSelect } from '../components/ListFilters';
import { Empty, Resource } from '../components/Feedback';
import { JobsTable } from '../components/JobsTable';
import { JobArraysTable } from '../components/JobArraysTable';
import { JobDetail } from '../components/JobDetail';
import type { JobAction } from '../components/JobActions';
import { RegistryLayout } from '../components/RegistryLayout';
import { ManualSubmissionNotice } from '../components/ManualSubmissionNotice';
import { WorkerlessJobsNotice } from '../components/QueuedJobWaitNotice';
import { ProjectTokenButton } from '../components/ProjectTokenButton';
import { LaunchDialog } from '../dialogs/LaunchDialog';
import { JobActionDialog } from '../dialogs/JobActionDialog';
import { ResumeDialog } from '../dialogs/ResumeDialog';
import { useResumedRunIds } from '../hooks/useResumedRunIds';
import { summarizeJobArrays } from '../lib/jobArrays';
import { shortId } from '../lib/jobDisplay';
import {
  filterJobs,
  presentOriginKinds,
  presentTargetIds,
  type JobListFilter,
} from '../lib/jobFilters';
import { JOB_ORIGIN_KINDS, type JobOriginKind } from '../lib/jobOrigin';
import { canControlJob } from '../lib/permissions';
import { workerlessJobGroups } from '../lib/queuedJobWait';
import { manualSubmissionGroups } from '../lib/manualSubmission';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';
import { jobOriginKindLabels, jobsTextTemplates } from '../i18n/jobs';

const STATUS_FILTERS = ['queued', 'claimed', 'running', 'finished', 'failed', 'canceled'] as const;

const asStatusFilter = (value: string): JobListFilter['status'] =>
  STATUS_FILTERS.find((status) => status === value) ?? '';
const asOriginFilter = (value: string): JobOriginKind | '' =>
  JOB_ORIGIN_KINDS.find((kind) => kind === value) ?? '';

/**
 * 一覧の上の絞り込み。起動元とコンピュータは、一覧に2種類以上あるときだけ選択欄を出す
 * （1種類なら絞り込んでも変わらない）。
 */
function JobFilterBar({
  jobs,
  targets,
  filter,
  onChange,
}: {
  jobs: JobListItem[];
  targets: ComputeTarget[];
  filter: JobListFilter;
  onChange: (name: 'q' | 'status' | 'origin' | 'target', value: string) => void;
}) {
  useLocale();
  const computerName = useComputerNames(targets);
  const originKinds = presentOriginKinds(jobs);
  const targetIds = presentTargetIds(jobs);
  return (
    <ListFilterBar label={text.jobFilters}>
      <ListFilterSearch
        label={text.jobSearch}
        value={filter.query}
        onChange={(value) => onChange('q', value)}
      />
      <ListFilterSelect
        label={text.status}
        value={filter.status}
        options={[
          { value: '', label: text.allStatus },
          ...STATUS_FILTERS.map((status) => ({ value: status, label: text[status] })),
        ]}
        onChange={(value) => onChange('status', value)}
      />
      {(originKinds.length > 1 || filter.origin) && (
        <ListFilterSelect
          label={text.jobOrigin}
          value={filter.origin}
          options={[
            { value: '', label: text.jobOriginAll },
            ...originKinds.map((kind) => ({ value: kind, label: jobOriginKindLabels[kind] })),
          ]}
          onChange={(value) => onChange('origin', value)}
        />
      )}
      {(targetIds.length > 1 || filter.targetId) && (
        <ListFilterSelect
          label={text.jobTarget}
          value={filter.targetId}
          options={[
            { value: '', label: text.jobTargetAll },
            ...targetIds.map((targetId) => ({ value: targetId, label: computerName(targetId) })),
          ]}
          onChange={(value) => onChange('target', value)}
        />
      )}
    </ListFilterBar>
  );
}

export function JobsPage() {
  useLocale();
  const { project, canEdit } = useProject();
  const { user } = useAuth();
  const navigate = useNavigate();
  const isNarrow = useMediaQuery(narrowerThan('md'));
  const [params, setParams] = useSearchParams();
  const selectedId = params.get('job') ?? '';
  const filter: JobListFilter = {
    query: params.get('q') ?? '',
    status: asStatusFilter(params.get('status') ?? ''),
    origin: asOriginFilter(params.get('origin') ?? ''),
    targetId: params.get('target') ?? '',
    arrayGroupId: params.get('array') ?? '',
  };
  const [showLaunch, setShowLaunch] = useState(false);
  const [jobAction, setJobAction] = useState<{ id: string; type: JobAction } | null>(null);
  const jobs = useQuery({
    key: `${project.id}:jobs`,
    load: (signal) => executionApi.jobs(project.id, signal),
    pollMs: EXECUTION_POLL_MS,
  });
  const targets = useProjectTargets(project.id);
  // 起動元に出すフックの名前。無ければフックのidを出す。
  const hooks = useQuery({ key: `${project.id}:job-hooks`, load: (signal) => hooksApi.list(project.id, signal) });
  const resumedRunIds = useResumedRunIds(project.id, jobs.value);
  const selected = jobs.value?.find((job) => job.id === selectedId);
  // ポーリングのたびに探し直し、ダイアログには今のJobを見せる。
  const jobForAction = jobAction && jobs.value?.find((job) => job.id === jobAction.id);
  // workerを読み込むまでは、どのJobにもworkerがいないとは言わない。
  const workers = useProjectWorkers(project.id);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const jobList = useRef<HTMLDivElement>(null);
  const shownJobId = useRef<string | null>(null);
  const selectedJobId = selected?.id ?? null;
  // Jobを選ぶ（または?job=つきで来る）と、一度だけ詳細の見出しへフォーカスを移す。広い画面では
  // 詳細は一覧の横に留まるので、選んだ行を一覧の中で見える位置へ送る（?job=つきで来たとき、行が
  // 下の方にあっても見つかる）。狭い画面では詳細が一覧の下にあるので、詳細へ送る。それを忘れるのは
  // ?job=が変わったときだけ。ポーリングの失敗で詳細が一瞬隠れても、次の成功でスクロールと
  // フォーカスをまた奪ってはいけない。
  useEffect(() => {
    if (shownJobId.current !== selectedId) shownJobId.current = null;
  }, [selectedId]);
  useEffect(() => {
    if (!selectedJobId || shownJobId.current === selectedJobId) return;
    shownJobId.current = selectedJobId;
    if (isNarrow) detailHeading.current?.scrollIntoView({ block: 'start' });
    else jobList.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
    detailHeading.current?.focus({ preventScroll: true });
  }, [selectedJobId, isNarrow]);
  const targetItems = targets.value ?? [];
  const hookItems = hooks.value ?? [];
  const submitTokenButton = (
    <ProjectTokenButton
      label={text.submitSetupIssueToken}
      scopes={TOKEN_PURPOSE_SCOPES.jobSubmission}
    />
  );
  const setParam = (name: string, value: string) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(name, value);
      else next.delete(name);
      return next;
    });
  const selectJob = (jobId: string) => setParam('job', jobId);
  const selectArray = (arrayGroupId: string) => setParam('array', arrayGroupId);
  // 一覧の上の絞り込みなど（`listHeader`）は一覧と一緒に出し、Jobの詳細を開いている間は隠す。
  const renderJobs = (items: JobListItem[], listHeader: ReactNode) => {
    const rows = filterJobs(items, filter);
    const table = (
      <div ref={jobList}>
        <JobsTable
          jobs={rows}
          targets={targetItems}
          hooks={hookItems}
          projectId={project.id}
          selectedId={selectedId}
          resumedRunIds={resumedRunIds.value}
          empty={text.jobsNoMatch}
          onSelectJob={selectJob}
          onSelectArray={selectArray}
        />
      </div>
    );
    return (
      <RegistryLayout
        list={
          <>
            {listHeader}
            {table}
          </>
        }
        isDetailOpen={Boolean(selected)}
        backLabel={textTemplates.backToList(text.jobs)}
        onBack={() => setParam('job', '')}
      >
        {selected && <JobDetail
          key={selected.id}
          ref={detailHeading}
          job={selected}
          projectId={project.id}
          targets={targetItems}
          hooks={hookItems}
          workers={workers.value}
          user={user}
          canControl={canControlJob(project.role, user.id, selected)}
          submitTokenButton={submitTokenButton}
          onAction={(type) => setJobAction({ id: selected.id, type })}
          onSelectJob={selectJob}
          onSelectArray={selectArray}
        />}
      </RegistryLayout>
    );
  };
  return (
    <section className="page jobs-page">
      <PageHeader
        title={text.jobs}
        eyebrow={project.name}
        actions={
          <>
            {canEdit && (
              <button className="button primary" onClick={() => setShowLaunch(true)}>
                <Play size={15} />
                {text.launch}
              </button>
            )}
            <button className="icon-button" aria-label={text.refresh} onClick={jobs.reload}>
              <RefreshCw size={17} />
            </button>
          </>
        }
      />
      {jobs.value && (
        <ManualSubmissionNotice
          groups={manualSubmissionGroups(jobs.value, targetItems, user)}
          tokenButton={submitTokenButton}
        />
      )}
      {jobs.value && workers.value && (
        <WorkerlessJobsNotice
          groups={workerlessJobGroups({
            jobs: jobs.value,
            targets: targetItems,
            workers: workers.value,
          })}
        />
      )}
      <Resource query={jobs}>
        {(items) => {
          // Jobが無いうちは絞り込みもarrayの表も出さず、次にすることだけを示す。
          if (!items.length) return <Empty>{text.jobsEmpty}</Empty>;
          const arrays = summarizeJobArrays(items);
          return (
            <>
              {renderJobs(items, (
                <>
                  {arrays.length > 0 && (
                    <JobArraysTable
                      arrays={arrays}
                      targets={targetItems}
                      hooks={hookItems}
                      projectId={project.id}
                      selectedArrayId={filter.arrayGroupId}
                      onSelectArray={selectArray}
                      onSelectJob={selectJob}
                    />
                  )}
                  {filter.arrayGroupId && (
                    <p className="notice">
                      <span>{jobsTextTemplates.jobArrayFilter(shortId(filter.arrayGroupId))}</span>
                      <button className="button small" onClick={() => setParam('array', '')}>
                        {text.jobArrayShowAll}
                      </button>
                    </p>
                  )}
                  <JobFilterBar
                    jobs={items}
                    targets={targetItems}
                    filter={filter}
                    onChange={setParam}
                  />
                </>
              ))}
            </>
          );
        }}
      </Resource>
      {showLaunch && (
        <LaunchDialog
          onClose={() => setShowLaunch(false)}
          onSaved={(job) => {
            setShowLaunch(false);
            jobs.reload();
            setParams({ job: job.id });
          }}
        />
      )}
      {jobAction?.type === 'resumeLatest' && (
        <ResumeDialog
          projectId={project.id}
          jobId={jobAction.id}
          onClose={() => setJobAction(null)}
        />
      )}
      {jobForAction && (jobAction.type === 'cancel' || jobAction.type === 'retry') && (
        <JobActionDialog
          projectId={project.id}
          job={jobForAction}
          targetName={
            targetItems.find((target) => target.id === jobForAction.targetId)?.name ??
            jobForAction.targetId
          }
          action={jobAction.type}
          onClose={() => setJobAction(null)}
          onDone={(retryRunId) => {
            setJobAction(null);
            jobs.reload();
            if (retryRunId) navigate(`/projects/${project.id}/runs/${retryRunId}`);
          }}
        />
      )}
    </section>
  );
}
