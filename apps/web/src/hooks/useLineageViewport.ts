import { useEffect, useRef } from 'react';
import { useReactFlow, useStore } from '@xyflow/react';
import type { LineageFlowLayout, LineageFlowNode } from '../types/lineage';
import { initialLineageViewport } from '../lib/lineageInitialViewport';
import { GRAPH_NODE_HEIGHT, GRAPH_NODE_WIDTH } from '../lib/lineageLayout';

// mado S3 Data Catalogの、選んだ項目に寄せる表示に合わせつつ、ラベルを読める大きさに保つ。
const SELECTION_FIT_VIEW = { padding: 1.1, minZoom: 0.9, maxZoom: 1.35, duration: 350 };

/**
 * 図の表示位置。開いた直後は、文字が読める倍率で全体か起点の項目のまわりを見せる（図ごとに1回。
 * その後の利用者の移動・拡大は変えない）。項目を選ぶと、その項目へ寄せる。
 */
export function useLineageViewport({
  graphKey,
  layout,
  startNodeId,
  selectedId,
}: {
  graphKey: string;
  layout: LineageFlowLayout;
  startNodeId: string | null;
  selectedId: string;
}) {
  const { fitView, setViewport } = useReactFlow<LineageFlowNode>();
  const canvasWidth = useStore((state) => state.width);
  const canvasHeight = useStore((state) => state.height);
  const initializedGraph = useRef('');
  const focusedSelection = useRef('');
  useEffect(() => {
    if (initializedGraph.current === graphKey || !canvasWidth || !canvasHeight) return;
    initializedGraph.current = graphKey;
    // 選んだ状態で開いた図（項目に絞った図）は、下の選択の処理がその項目へ寄せる。
    if (selectedId) return;
    const startNode = layout.nodes.find((node) => node.id === startNodeId);
    void setViewport(
      initialLineageViewport({
        canvas: { width: canvasWidth, height: canvasHeight },
        content: layout,
        startPoint: startNode
          ? {
              x: startNode.position.x + GRAPH_NODE_WIDTH / 2,
              y: startNode.position.y + GRAPH_NODE_HEIGHT / 2,
            }
          : null,
      }),
    );
  }, [canvasHeight, canvasWidth, graphKey, layout, selectedId, setViewport, startNodeId]);
  useEffect(() => {
    if (!selectedId) {
      focusedSelection.current = '';
      return;
    }
    const focusKey = `${graphKey}:${selectedId}`;
    if (focusedSelection.current === focusKey) return;
    const frame = requestAnimationFrame(() => {
      focusedSelection.current = focusKey;
      void fitView({ ...SELECTION_FIT_VIEW, nodes: [{ id: selectedId }] });
    });
    return () => cancelAnimationFrame(frame);
  }, [fitView, graphKey, selectedId]);
}
