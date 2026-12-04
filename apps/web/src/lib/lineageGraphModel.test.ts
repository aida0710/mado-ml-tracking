import { describe, expect, it } from 'vitest';
import type { LineageGraph, LineageNode } from '@mmt/contracts';
import { toLineageFlowElements } from './lineageGraphModel';
import { lineageNodeUrl } from './lineageNodeUrl';
import { lineageLabelWidth, splitLineageLabel } from './lineageNodeLabel';

const kinds: LineageNode['kind'][] = [
  'datasetVersion',
  'run',
  'modelVersion',
  'codeVersion',
];

describe('MMTの関係と詳細へのリンク', () => {
  it('全種類を保持し、同じ両端の複数関係を別の識別子にする', () => {
    const graph: LineageGraph = {
      nodes: kinds.map((kind) => ({ id: kind, kind, label: kind })),
      edges: [
        { source: 'run', target: 'modelVersion', relation: 'outputModel' },
        { source: 'run', target: 'modelVersion', relation: 'model' },
        { source: 'missing', target: 'modelVersion', relation: 'model' },
      ],
    };
    const before = structuredClone(graph);
    const elements = toLineageFlowElements({ graph });
    expect(elements.nodes.map((node) => node.data.node.kind)).toEqual(kinds);
    expect(elements.edges).toHaveLength(2);
    expect(new Set(elements.edges.map((edge) => edge.id)).size).toBe(2);
    expect(graph).toEqual(before);
  });

  it('種類に応じた詳細を開く', () => {
    const urls = kinds.map((kind) =>
      lineageNodeUrl('project', { id: kind, kind, label: kind }),
    );
    expect(urls).toEqual([
      '/projects/project/datasets?version=datasetVersion',
      '/projects/project/runs/run',
      '/projects/project/models?version=modelVersion',
      '/projects/project/codes?version=codeVersion',
    ]);
  });

  it('長い名前は末尾を分けて残すので、同じ前置きでも見分けられる', () => {
    const first = splitLineageLabel('推論出力の音声 run-9233bdc3-3649-43c2-967d-3307fe08d21b', 9);
    const second = splitLineageLabel('推論出力の音声 run-06882824-f1f5-4b06-8fa9-c40ecf6d1543', 9);
    expect(first).toEqual({ head: '推論出力の音声 run-9233bdc3-3649-43c2-967d-330', tail: '7fe08d21b' });
    expect(first.tail).not.toBe(second.tail);
  });

  it('日本語の末尾は全角を2文字分と数え、Runの名前の違いが出る所を残す', () => {
    const label = 'voice/推論出力の音声 / Run「登録時に推論: 1」';
    const { head, tail } = splitLineageLabel(label, 9);
    expect(tail).toBe('推論: 1」');
    expect(lineageLabelWidth(tail)).toBeLessThanOrEqual(9);
    expect(head + tail).toBe(label);
  });

  it('空白で終わる先頭や、空白で始まる末尾も、つなげると元の名前に戻る', () => {
    const label = '学習 2回目（60 step, lr 0.1）';
    const { head, tail } = splitLineageLabel(label, 9);
    expect(tail).toBe(' lr 0.1）');
    expect(head + tail).toBe(label);
  });
});
