import { describe, expect, it } from 'vitest';
import type { JobListItem } from '@mmt/contracts';
import { queuedJob } from '../../tests/fixtures/execution';
import { filterJobs, presentOriginKinds, presentTargetIds, type JobListFilter } from './jobFilters';

const listItem = (overrides: Partial<JobListItem>): JobListItem => ({
  ...queuedJob,
  runName: 'train-base',
  runKind: 'training',
  taskId: null,
  taskName: null,
  sweepEarlyStopped: false,
  createdBy: 'user-1',
  createdByName: '研究者A',
  hasResumeCheckpoint: false,
  sweepTrial: null,
  automationRule: null,
  workflowExecution: null,
  requiredWorkerCapabilities: [],
  ...overrides,
});
const noFilter: JobListFilter = { query: '', status: '', origin: '', targetId: '', arrayGroupId: '' };

const manual = listItem({ id: 'aaaa1111-manual', runName: 'train-base', taskName: '音声合成 学習' });
const trial = listItem({
  id: 'bbbb2222-trial',
  runName: 'lr grid-1',
  status: 'failed',
  targetId: 'gpu-node',
  sweepTrial: { sweepId: 'sweep-1', sweepName: 'lr探索', trialIndex: 1 },
});
const automated = listItem({
  id: 'cccc3333-rule',
  runName: '登録時に推論: 2',
  automationRule: { ruleId: 'rule-1', ruleName: '登録時に推論' },
  hookId: 'hook-1',
});

describe('Jobsの一覧の絞り込み', () => {
  it('検索はRun名・Task名・JobのIDの一部に、大文字と小文字を区別せずに一致する', () => {
    const jobs = [manual, trial, automated];
    expect(filterJobs(jobs, { ...noFilter, query: 'LR GRID' })).toEqual([trial]);
    expect(filterJobs(jobs, { ...noFilter, query: '音声合成' })).toEqual([manual]);
    expect(filterJobs(jobs, { ...noFilter, query: 'cccc3333' })).toEqual([automated]);
    expect(filterJobs(jobs, { ...noFilter, query: '  ' })).toEqual(jobs);
  });

  it('状態・起動元・コンピュータの条件は、すべてに合うJobだけを残す', () => {
    const jobs = [manual, trial, automated];
    expect(filterJobs(jobs, { ...noFilter, status: 'failed' })).toEqual([trial]);
    expect(filterJobs(jobs, { ...noFilter, origin: 'automation' })).toEqual([automated]);
    expect(filterJobs(jobs, { ...noFilter, targetId: 'gpu-node', origin: 'manual' })).toEqual([]);
  });

  it('選択欄には一覧に現れる起動元とコンピュータだけを、決まった順で出す', () => {
    expect(presentOriginKinds([automated, manual, trial])).toEqual(['manual', 'sweep', 'automation']);
    expect(presentTargetIds([manual, trial, automated])).toEqual(['target', 'gpu-node']);
  });
});
