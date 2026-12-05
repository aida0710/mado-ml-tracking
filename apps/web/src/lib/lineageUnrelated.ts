import type { LineageGraph } from '@mmt/contracts';

/**
 * ほかの項目と関係を持たない項目（入力も出力も記録していないRunなど）を除いたグラフと、除いた件数。
 * Projectの全体の図では、こうした項目が何百と並ぶと、つながりのある項目を探せなくなる。
 * 関係が1つも無いグラフは、除くと図が空になるのでそのまま返す。
 */
export function withoutUnrelatedNodes(graph: LineageGraph): { graph: LineageGraph; unrelatedCount: number } {
  if (!graph.edges.length) return { graph, unrelatedCount: 0 };
  const relatedIds = new Set(graph.edges.flatMap((edge) => [edge.source, edge.target]));
  const relatedNodes = graph.nodes.filter((node) => relatedIds.has(node.id));
  return {
    graph: { nodes: relatedNodes, edges: graph.edges },
    unrelatedCount: graph.nodes.length - relatedNodes.length,
  };
}
