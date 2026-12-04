import type { JobListItem, JobStatus } from '@mmt/contracts';
import { JOB_ORIGIN_KINDS, jobOriginKind, type JobOriginKind } from './jobOrigin';

/** Jobsの一覧の絞り込み。空文字の項目は絞り込まない。 */
export interface JobListFilter {
  /** Run名・Task名・JobのIDの一部（大文字と小文字を区別しない）。 */
  query: string;
  status: JobStatus | '';
  origin: JobOriginKind | '';
  targetId: string;
  arrayGroupId: string;
}

function matchesQuery(job: JobListItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [job.runName, job.taskName ?? '', job.id].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

export function filterJobs(jobs: readonly JobListItem[], filter: JobListFilter): JobListItem[] {
  return jobs.filter(
    (job) =>
      matchesQuery(job, filter.query) &&
      (!filter.status || job.status === filter.status) &&
      (!filter.origin || jobOriginKind(job) === filter.origin) &&
      (!filter.targetId || job.targetId === filter.targetId) &&
      (!filter.arrayGroupId || job.arrayGroupId === filter.arrayGroupId),
  );
}

/**
 * 一覧に現れる値だけを、決まった順で返す。値が1つしか無い項目は絞り込んでも変わらないので、
 * 画面はその選択欄を出さない。
 */
export function presentOriginKinds(jobs: readonly JobListItem[]): JobOriginKind[] {
  const present = new Set(jobs.map(jobOriginKind));
  return JOB_ORIGIN_KINDS.filter((kind) => present.has(kind));
}

export function presentTargetIds(jobs: readonly JobListItem[]): string[] {
  return [...new Set(jobs.map((job) => job.targetId))];
}
