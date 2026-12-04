import type { LineageGraph } from '@mmt/contracts';
import { displayDatasetVersionName, runNamesOf } from './datasetVersionLabel';

/**
 * データセットのバージョンの項目名（「<データセット名> <バージョン>」）に入った`run-<Run id>`を、
 * 図にあるそのRunの名前で呼ぶ。図に無いRunはidを縮める。検索・図・関係の表が同じ名前を使う。
 */
export function withRunNamedVersionLabels(graph: LineageGraph): LineageGraph {
  const runNames = runNamesOf(
    graph.nodes.filter((node) => node.kind === 'run').map((node) => ({ id: node.id, name: node.label })),
  );
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.kind === 'datasetVersion' ? { ...node, label: displayDatasetVersionName(node.label, runNames) } : node,
    ),
  };
}
