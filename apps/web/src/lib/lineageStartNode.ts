import type { LineageGraph } from '@mmt/contracts';

/**
 * 図を開いたときに真ん中に寄せる項目。新しいRunから順に見て、ほかの項目とつながっている最初の
 * Run（データを入力にした学習、モデルを使った評価など）。つながったものが無ければ図にある最初の
 * Run。どれも図に無ければnull（図の左上から見せる）。
 */
export function lineageStartNodeId(graph: LineageGraph, newestRunIds: readonly string[]): string | null {
  const nodeIds = new Set(graph.nodes.map((node) => node.id));
  const connectedIds = new Set(graph.edges.flatMap((edge) => [edge.source, edge.target]));
  const runsInGraph = newestRunIds.filter((id) => nodeIds.has(id));
  return runsInGraph.find((id) => connectedIds.has(id)) ?? runsInGraph[0] ?? null;
}
