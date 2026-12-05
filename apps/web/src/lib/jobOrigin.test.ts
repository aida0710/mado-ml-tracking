import { describe, expect, it } from 'vitest';
import type { JobListItem } from '@mmt/contracts';
import { queuedJob } from '../../tests/fixtures/execution';
import { hasOriginDetails, jobOriginKind } from './jobOrigin';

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
const manual = listItem({ id: 'manual' });
const automated = listItem({
  id: 'rule',
  automationRule: { ruleId: 'rule-1', ruleName: '登録時に推論' },
  hookId: 'hook-1',
});
const trial = listItem({ sweepTrial: { sweepId: 'sweep-1', sweepName: 'lr探索', trialIndex: 1 } });

describe('Jobの起動元', () => {
  it('Sweep・自動実行・ワークフロー・フック・親Jobのどれも無いJobは人が起動したものになる', () => {
    expect(jobOriginKind(manual)).toBe('manual');
    expect(jobOriginKind(trial)).toBe('sweep');
    expect(jobOriginKind(listItem({ parentJobId: 'driver' }))).toBe('parentJob');
    expect(jobOriginKind(listItem({ workflowExecution: { workflowId: 'w', executionId: 'e' } }))).toBe(
      'workflow',
    );
  });

  it('自動実行とフックの両方が当てはまるJobは、自動実行が始めたものとして数える', () => {
    expect(jobOriginKind(automated)).toBe('automation');
  });

  it('人が起動したJobでも、arrayの1つなら起動元の欄にarrayの番号を出す', () => {
    expect(hasOriginDetails(manual)).toBe(false);
    expect(hasOriginDetails(listItem({ arrayGroupId: 'array-1', arrayIndex: 0, arraySize: 4 }))).toBe(true);
  });
});
