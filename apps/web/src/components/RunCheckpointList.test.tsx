import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Run, RunCheckpoint, RunCheckpointPage } from '@mmt/contracts';
import type { QueryState } from '../hooks/useQuery';
import { RunCheckpointList } from './RunCheckpointList';

// 静的な描画では読み込みが走らないので、一覧の中身はテストごとに決める。
const listed = vi.hoisted(() => ({ items: [] as RunCheckpoint[] }));
vi.mock('../hooks/useRunCheckpoints', () => ({
  useRunCheckpoints: (): QueryState<RunCheckpointPage> => ({
    value: { items: listed.items },
    loading: false,
    error: null,
    reload: () => {},
  }),
}));

const failedRun = {
  id: 'run-a',
  projectId: 'project',
  status: 'failed',
  createdBy: 'editor-a',
  createdByName: '研究者',
} as Run;

const savedCheckpoint = {
  id: 'checkpoint-a',
  step: 100,
  retained: true,
  createdAt: '2026-01-01T00:00:00Z',
  totalSize: 1024,
  manifest: { includesOptimizer: true, framework: 'pytorch' },
  artifacts: [],
} as unknown as RunCheckpoint;

const render = (run: Run, canRetryJob: boolean) =>
  renderToStaticMarkup(<RunCheckpointList run={run} canRetryJob={canRetryJob} />);

const CREATOR_ONLY = 'checkpointからの再開は、このRunの作成者かProject adminだけができます。';
const SHOW_HIDDEN = '保持数を超えた古いcheckpointも表示する';
const EMPTY = 'このRunのcheckpointはまだありません。';

describe('Runのcheckpointの一覧', () => {
  beforeEach(() => {
    listed.items = [savedCheckpoint];
  });

  it('Jobを再実行できない人には、止まったRunでも再開を出さず理由を文で示す', () => {
    expect(render(failedRun, false)).toContain(CREATOR_ONLY);
  });

  it('再実行できる人と、まだ止まっていないRunには理由を出さない', () => {
    expect(render(failedRun, true)).not.toContain(CREATOR_ONLY);
    expect(render({ ...failedRun, status: 'running' }, false)).not.toContain(CREATOR_ONLY);
  });

  it('checkpointが無いと空の案内だけになり、古いものを出す切り替えと再開の理由は出ない', () => {
    listed.items = [];
    const html = render(failedRun, false);
    expect(html).toContain(EMPTY);
    expect(html).not.toContain(SHOW_HIDDEN);
    expect(html).not.toContain(CREATOR_ONLY);
  });

  it('checkpointがあると古いものを出す切り替えを出す', () => {
    expect(render(failedRun, true)).toContain(SHOW_HIDDEN);
  });
});
