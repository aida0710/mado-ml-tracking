import { describe, expect, it } from 'vitest';
import type { LineageGraph } from '@mmt/contracts';
import { withoutUnrelatedNodes } from './lineageUnrelated';

const data = { id: 'data', kind: 'datasetVersion', label: '学習データ v1' } as const;
const train = { id: 'train', kind: 'run', label: '学習' } as const;
const note = { id: 'note', kind: 'run', label: '記録だけのRun' } as const;

describe('つながりの無い項目を除いたLineage', () => {
  it('関係を持たない項目を除き、その件数を返す', () => {
    const graph: LineageGraph = {
      nodes: [data, train, note],
      edges: [{ source: 'data', target: 'train', relation: 'input' }],
    };
    const { graph: related, unrelatedCount } = withoutUnrelatedNodes(graph);
    expect(related.nodes.map((node) => node.id)).toEqual(['data', 'train']);
    expect(related.edges).toEqual(graph.edges);
    expect(unrelatedCount).toBe(1);
  });

  it('関係が1つも無いグラフは、そのまま返す', () => {
    const graph: LineageGraph = { nodes: [train, note], edges: [] };
    expect(withoutUnrelatedNodes(graph)).toEqual({ graph, unrelatedCount: 0 });
  });
});
