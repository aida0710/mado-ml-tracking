import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { Hook, JobListItem } from '@mmt/contracts';
import { JobsTable } from './JobsTable';
import { JobActions } from './JobActions';
import { JobDetailsList } from './JobDetailsList';
import { ManualSubmissionNotice } from './ManualSubmissionNotice';
import { computeTarget, queuedJob, siteTarget } from '../../tests/fixtures/execution';

afterEach(() => vi.unstubAllGlobals());

const listItem = (overrides: Partial<JobListItem>): JobListItem => ({
  ...queuedJob,
  runName: 'Generate speech',
  runKind: 'processing',
  taskId: null,
  taskName: null,
  sweepEarlyStopped: false,
  createdBy: 'user-researcher',
  createdByName: '研究者A',
  hasResumeCheckpoint: false,
  sweepTrial: null,
  automationRule: null,
  workflowExecution: null,
  requiredWorkerCapabilities: [],
  ...overrides,
});
const siteJob = listItem({
  id: 'site-job-0001',
  targetId: siteTarget.id,
  status: 'claimed',
  phase: 'submitted',
  gpuCount: 4,
  schedulerJobId: '12345.pbs',
  runnerHost: null,
  arrayGroupId: 'array-0001',
  arrayIndex: 3,
  arraySize: 64,
  parentJobId: 'driver-job-0001',
  hookId: 'hook-0001',
});
const hooks = [{ id: 'hook-0001', name: 'Shard generation' }] as Hook[];

function render(jobs: JobListItem[], { compact = false } = {}) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <JobsTable
        jobs={jobs}
        targets={[computeTarget, siteTarget]}
        hooks={hooks}
        projectId="project"
        selectedId=""
        compact={compact}
        resumedRunIds={undefined}
        empty="なし"
        onSelectJob={() => undefined}
        onSelectArray={() => undefined}
      />
    </MemoryRouter>,
  );
}

function renderActions(job: JobListItem, canControl = true) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <JobActions job={job} projectId="project" canControl={canControl} onAction={() => undefined} />
    </MemoryRouter>,
  );
}

function renderDetails(job: JobListItem) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <JobDetailsList
        job={job}
        targets={[computeTarget, siteTarget]}
        target={computeTarget}
        hooks={hooks}
        projectId="project"
        onSelectJob={() => undefined}
        onSelectArray={() => undefined}
      />
    </MemoryRouter>,
  );
}

describe('Jobsの一覧', () => {
  it('siteのJobに段階、スケジューラのジョブID、GPU数、arrayの番号、親Jobとフックを表示する', () => {
    const html = render([siteJob]);
    expect(html).toContain('待ち行列');
    expect(html).toContain('12345.pbs');
    expect(html).toContain('GPU ×4');
    expect(html).toContain('3 / 64');
    expect(html).toContain('driver-j');
    expect(html).toContain('href="/projects/project/hooks?hook=hook-0001"');
    expect(html).toContain('Shard generation');
  });

  it('時間切れで終わったJobには終了の理由を、手動投入待ちのJobにはその段階を示す', () => {
    const html = render([
      listItem({ id: 'ended', status: 'failed', phase: 'running', endReason: 'timed_out' }),
      listItem({ id: 'manual', targetId: siteTarget.id, phase: 'waiting_manual' }),
    ]);
    expect(html).toContain('時間切れ');
    expect(html).toContain('手動投入待ち');
    expect(html).not.toContain('>実行中<');
  });

  it('sshのJobはGPU IDを表示し、siteの欄は空にする', () => {
    const html = render([listItem({ id: 'ssh', gpuIds: ['0', '1'], gpuCount: 2 })]);
    expect(html).toContain('0, 1');
    expect(html).not.toContain('GPU ×');
    expect(html).not.toContain('待ち行列');
  });

  it('一覧の行には停止・再実行を出さず、作成者は起動元の列に添える', () => {
    const html = render([
      listItem({ id: 'mine', status: 'failed', createdByName: '研究者B' }),
      listItem({
        id: 'trial',
        createdByName: '研究者C',
        sweepTrial: { sweepId: 'sweep-1', sweepName: 'lr探索', trialIndex: 3 },
      }),
    ]);
    expect(html).toContain('研究者B');
    expect(html).toContain('研究者C');
    expect(html).not.toContain('新しいRunで再実行');
    expect(html).not.toContain('停止を要求');
  });

  it('Jobを選んで詳細を横に出すと、一覧はJob・状態・作成日時の列だけになる', () => {
    const html = render([siteJob], { compact: true });
    expect(html).toContain('Generate speech');
    expect(html).toContain('待ち行列');
    expect(html).not.toContain('GPU ×4');
    expect(html).not.toContain('Shard generation');
  });

  it('起動元にSweepの試行と自動実行のルールを出し、Sweepへはリンクする', () => {
    const html = render([
      listItem({
        id: 'trial',
        sweepTrial: { sweepId: 'sweep-1', sweepName: 'lr探索', trialIndex: 3 },
      }),
      listItem({ id: 'rule', automationRule: { ruleId: 'rule-1', ruleName: '登録時に推論' } }),
    ]);
    expect(html).toContain('href="/projects/project/sweeps/sweep-1"');
    expect(html).toContain('Sweep: lr探索 #3');
    expect(html).toContain('自動実行: 登録時に推論');
  });
});

describe('選んだJobの操作', () => {
  it('停止・再実行できない人には、ボタンの代わりに理由を文で示す', () => {
    const job = listItem({ status: 'running' });
    expect(renderActions(job)).toContain('停止を要求');
    const html = renderActions(job, false);
    expect(html).not.toContain('停止を要求');
    // ツールチップはタッチやキーボードでは読めないので、理由は文にする。
    expect(html).toContain('>停止・再実行は作成者かProject adminだけができます<');
  });

  it('最新checkpointからの再開は、再開できるcheckpointがあるJobにだけ出す', () => {
    const failed = { status: 'failed' as const };
    const withCheckpoint = renderActions(listItem({ ...failed, hasResumeCheckpoint: true }));
    expect(withCheckpoint).toContain('最新checkpointから再開');
    const without = renderActions(listItem({ ...failed, hasResumeCheckpoint: false }));
    expect(without).not.toContain('最新checkpointから再開');
    expect(without).toContain('新しいRunで再実行');
  });

  it('ワークフローのステップのJobには、APIが断る再実行ではなくワークフローの画面での再開を案内する', () => {
    const html = renderActions(
      listItem({
        status: 'failed',
        hasResumeCheckpoint: true,
        workflowExecution: { workflowId: 'wf-1', executionId: 'ex-1' },
      }),
    );
    expect(html).not.toContain('新しいRunで再実行');
    expect(html).not.toContain('最新checkpointから再開');
    expect(html).toContain('href="/projects/project/workflows/wf-1?execution=ex-1"');
    expect(html).toContain('ワークフローの画面で再開');
  });

  it('完了したワークフローのステップのJobには、再開ではなくワークフローを開く案内を出す', () => {
    const html = renderActions(
      listItem({ status: 'finished', workflowExecution: { workflowId: 'wf-1', executionId: 'ex-1' } }),
    );
    expect(html).not.toContain('再開');
    expect(html).not.toContain('新しいRunで再実行');
    expect(html).toContain('ワークフローを開く');
  });
});

describe('選んだJobの項目', () => {
  it('一覧で減らした列（Run・Task・起動元・作成者・実行先）も、詳細にはすべて出す', () => {
    const html = renderDetails(
      listItem({ taskId: 'task-1', taskName: '音声合成', createdByName: '研究者A' }),
    );
    expect(html).toContain('href="/projects/project/runs/run"');
    expect(html).toContain('href="/projects/project/tasks?id=task-1"');
    expect(html).toContain('ユーザーが起動');
    expect(html).toContain('研究者A');
    expect(html).toContain(computeTarget.name);
  });

  it('人が最大試行回数を超えて再実行したJobは、上限が自動の再実行のものだと示す', () => {
    expect(renderDetails(listItem({ attempt: 2, maxAttempts: 3 }))).toContain('2 / 3');
    expect(renderDetails(listItem({ attempt: 2, maxAttempts: 1 }))).toContain(
      '2（自動の再実行は1回目まで）',
    );
  });
});

describe('手動投入の案内', () => {
  it('手動投入を待つsiteごとに、本人が実行するコマンドを表示する', () => {
    // コマンドの下の準備の案内は、`mado-tracking submit`の接続先をこのページのアドレスにする。
    vi.stubGlobal('window', { location: { origin: 'https://mmt.example.test' } });
    const html = renderToStaticMarkup(
      <ManualSubmissionNotice
        groups={[
          { targetId: 'site', targetName: 'Mirage', waitingJobs: 2, ownership: { kind: 'global' } },
        ]}
      />,
    );
    expect(html).toContain('Mirage: 2件');
    expect(html).toContain('mado-tracking submit --site site');
    // 説明の文は所有者の--allに触れるが、所有していないsiteにはそのコマンドを出さない。
    expect(html).not.toContain('--all</code>');
    expect(renderToStaticMarkup(<ManualSubmissionNotice groups={[]} />)).toBe('');
  });
});
