import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { Run } from '@mmt/contracts';
import { RunExecutionSnapshot } from './RunExecutionSnapshot';

const run = {
  id: 'run-1',
  projectId: 'project-1',
  taskId: null,
  taskRevision: null,
  executionSnapshot: {
    codeVersionId: 'code-version-1',
    mode: 'run',
    source: null,
    runtime: { kind: 'python' },
    entrypoint: ['python', 'train.py', '--note', 'two words'],
    requirements: [],
    environment: {},
  },
} as unknown as Run;

const render = (snapshotRun: Run) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <RunExecutionSnapshot run={snapshotRun} />
    </MemoryRouter>,
  );

describe('Runの実行スナップショット', () => {
  it('実行コマンドはJSONの配列ではなく、ターミナルに打つ1行で出す', () => {
    const html = render(run);
    expect(html).toContain('<dt>実行コマンド</dt>');
    expect(html).toContain('python train.py --note &#x27;two words&#x27;</code>');
    expect(html).not.toContain('[&quot;python&quot;');
  });

  it('コマンドが空なら、空の配列の代わりに「—」を出す', () => {
    const empty = { ...run, executionSnapshot: { ...run.executionSnapshot!, entrypoint: [] } } as Run;
    expect(render(empty)).toContain('<dt>実行コマンド</dt><dd>—</dd>');
  });
});
