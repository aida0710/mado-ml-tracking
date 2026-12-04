import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { WorkflowVersion } from '@mmt/contracts';
import { WorkflowVersionDetails } from './WorkflowVersionDetails';
import { DATASET_VERSION_ID, processingTask, trainingTask } from '../../../tests/fixtures/workflows';

const version: WorkflowVersion = {
  id: '00000000-0000-4000-8000-000000000a01',
  projectId: processingTask.projectId,
  workflowId: '00000000-0000-4000-8000-000000000a02',
  revision: 2,
  createdBy: 'user-1',
  createdAt: '2026-10-12T00:00:00Z',
  steps: [
    {
      key: 'prepare',
      name: '音声の前処理',
      task: processingTask,
      inputs: [
        {
          source: { kind: 'dataset', datasetVersionId: DATASET_VERSION_ID },
          role: 'input',
          weight: 1,
          selection: {},
        },
      ],
      modelFromStepKey: null,
      qualityGates: [],
    },
    {
      key: 'train',
      name: '学習',
      task: trainingTask,
      inputs: [
        {
          source: { kind: 'step', stepKey: 'prepare', datasetName: null },
          role: 'training',
          weight: 1,
          selection: {},
        },
      ],
      modelFromStepKey: 'prepare',
      qualityGates: [],
    },
  ],
};

const render = () =>
  renderToStaticMarkup(
    <MemoryRouter>
      <WorkflowVersionDetails version={version} />
    </MemoryRouter>,
  );

describe('ワークフローのバージョンのステップ', () => {
  it('ステップは折りたたまずに出す', () => {
    const html = render();
    expect(html).not.toContain('<details class="workflow-definition"');
    expect(html).toContain('音声の前処理');
    expect(html).toContain('学習');
  });

  it('前のステップの出力と入力モデルは、ステップのキーではなくステップ名で示す', () => {
    const html = render();
    expect(html).toContain('ステップ「音声の前処理」の出力すべて');
    expect(html).toContain('ステップ「音声の前処理」の出力');
    expect(html).not.toContain('prepare');
  });

  it('入力モデルの無いステップは「—」にする', () => {
    expect(render()).toMatch(/入力モデル<\/dt><dd>—<\/dd>/);
  });

  it('名前を読み込むまでのデータセットバージョンとコードバージョンは、idのままリンクにする', () => {
    const html = render();
    expect(html).toContain(`href="/projects/${version.projectId}/datasets?version=${DATASET_VERSION_ID}"`);
    expect(html).toContain(processingTask.codeVersionId);
  });
});
