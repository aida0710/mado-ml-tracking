import type { LineageGraph } from '@mmt/contracts';
import { displayDatasetVersionName, NO_RUN_NAMES, runNamesOf, type RunNames } from './datasetVersionLabel';

/** データセットのバージョンの項目名。`run-<Run id>`の入ったものから、名前を読むRunを探すのに使う。 */
export function datasetVersionNodeLabels(graph: LineageGraph): string[] {
  return graph.nodes.filter((node) => node.kind === 'datasetVersion').map((node) => node.label);
}

/**
 * データセットのバージョンの項目名（「<データセット名> <バージョン>」）に入った`run-<Run id>`を、
 * 図にあるそのRunの名前で呼ぶ。図に無いRun（モデルバージョンの帯に出る、推論の出力を作ったRunなど）は
 * `loadedRunNames`で名前を渡せる。どちらにも無いRunはidを縮める。検索・図・関係の表が同じ名前を使う。
 */
export function withRunNamedVersionLabels(graph: LineageGraph, loadedRunNames: RunNames = NO_RUN_NAMES): LineageGraph {
  const runNames = new Map([
    ...loadedRunNames,
    ...runNamesOf(
      graph.nodes.filter((node) => node.kind === 'run').map((node) => ({ id: node.id, name: node.label })),
    ),
  ]);
  return {
    ...graph,
    nodes: graph.nodes.map((node) =>
      node.kind === 'datasetVersion' ? { ...node, label: displayDatasetVersionName(node.label, runNames) } : node,
    ),
  };
}
