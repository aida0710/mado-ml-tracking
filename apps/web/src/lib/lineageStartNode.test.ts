import { describe, expect, it } from 'vitest';
import type { LineageGraph } from '@mmt/contracts';
import { lineageStartNodeId } from './lineageStartNode';

const graph: LineageGraph = {
  nodes: [
    { id: 'data', kind: 'datasetVersion', label: '学習データ v1' },
    { id: 'train', kind: 'run', label: '学習' },
    { id: 'eval', kind: 'run', label: '評価' },
    { id: 'note', kind: 'run', label: '記録だけのRun' },
  ],
  edges: [
    { source: 'data', target: 'train', relation: 'input' },
    { source: 'train', target: 'eval', relation: 'parentRun' },
  ],
};

describe('Lineageの図を開いたときの起点', () => {
  it('新しいRunのうち、つながりのある最初のRunを選ぶ', () => {
    expect(lineageStartNodeId(graph, ['note', 'eval', 'train'])).toBe('eval');
  });

  it('図に無いRunは飛ばす', () => {
    expect(lineageStartNodeId(graph, ['deleted', 'train'])).toBe('train');
  });

  it('つながったRunが無ければ図にある最初のRunを選ぶ', () => {
    expect(lineageStartNodeId(graph, ['note'])).toBe('note');
  });

  it('図にRunが無ければ起点を決めない', () => {
    expect(lineageStartNodeId(graph, ['deleted'])).toBeNull();
    expect(lineageStartNodeId(graph, [])).toBeNull();
  });
});
