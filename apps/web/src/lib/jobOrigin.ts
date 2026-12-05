import type { JobListItem } from '@mmt/contracts';
import { jobArrayMemberLabel } from './jobDisplay';

/**
 * Jobを始めたもの。人が［ジョブを起動］やTaskから始めたJobは`manual`。ひとつのJobに複数が
 * 当てはまるとき（フックが始めたarrayの1つなど）は、この並びで先のものとする。
 */
export const JOB_ORIGIN_KINDS = [
  'manual',
  'sweep',
  'automation',
  'workflow',
  'hook',
  'parentJob',
] as const;
export type JobOriginKind = (typeof JOB_ORIGIN_KINDS)[number];

export function jobOriginKind(
  job: Pick<
    JobListItem,
    'sweepTrial' | 'automationRule' | 'workflowExecution' | 'hookId' | 'parentJobId'
  >,
): JobOriginKind {
  if (job.sweepTrial) return 'sweep';
  if (job.automationRule) return 'automation';
  if (job.workflowExecution) return 'workflow';
  if (job.hookId) return 'hook';
  if (job.parentJobId) return 'parentJob';
  return 'manual';
}

/**
 * 人のほかにJobを始めたものか、Jobが属するarrayがあるか。無ければ、ユーザーが［ジョブを起動］か
 * Taskから1つだけ始めたJob。
 */
export function hasOriginDetails(job: JobListItem): boolean {
  return jobOriginKind(job) !== 'manual' || Boolean(job.arrayGroupId && jobArrayMemberLabel(job));
}
