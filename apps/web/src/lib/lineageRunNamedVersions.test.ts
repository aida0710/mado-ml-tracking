import { describe, expect, it } from 'vitest';
import { datasetVersionNodeLabels, withRunNamedVersionLabels } from './lineageRunNamedVersions';

const runId = 'a422fc09-73e1-4849-954a-18d7cf4fa1c0';
const otherRunId = '873a0928-6e2d-4288-9ee6-d8fcecc1e58e';

describe('Lineageのrun-<Run id>と名付けたバージョン', () => {
  it('図にあるRunの名前で呼び、図に無いRunはidを縮める', () => {
    const graph = withRunNamedVersionLabels({
      nodes: [
        { id: runId, kind: 'run', label: '登録時に推論: 2' },
        { id: 'output', kind: 'datasetVersion', label: `推論出力の音声 run-${runId}` },
        { id: 'older', kind: 'datasetVersion', label: `推論出力の音声 run-${otherRunId}` },
      ],
      edges: [],
    });
    expect(graph.nodes.map((node) => node.label)).toEqual([
      '登録時に推論: 2',
      '推論出力の音声 Run「登録時に推論: 2」',
      '推論出力の音声 run-873a0928…',
    ]);
  });

  it('図に無いRunも、読んだ名前を渡せばその名前で呼ぶ', () => {
    const graph = withRunNamedVersionLabels(
      {
        nodes: [
          { id: 'training', kind: 'run', label: '学習 2回目' },
          { id: 'output', kind: 'datasetVersion', label: `voice/推論出力の音声 / run-${otherRunId}` },
        ],
        edges: [{ source: 'output', target: 'training', relation: 'input' }],
      },
      new Map([[otherRunId, '登録時に推論: 1']]),
    );
    expect(graph.nodes.map((node) => node.label)).toEqual(['学習 2回目', 'voice/推論出力の音声 / Run「登録時に推論: 1」']);
  });

  it('名前を読むRunを探すため、データセットのバージョンの項目名だけを取り出す', () => {
    expect(
      datasetVersionNodeLabels({
        nodes: [
          { id: runId, kind: 'run', label: `run-${runId}` },
          { id: 'output', kind: 'datasetVersion', label: `推論出力の音声 run-${otherRunId}` },
        ],
        edges: [],
      }),
    ).toEqual([`推論出力の音声 run-${otherRunId}`]);
  });
});
