import { useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useStore,
  type NodeChange,
} from '@xyflow/react';
import type { LineageCanvasProps, LineageFlowNode } from '../types/lineage';
import { toLineageFlowElements } from '../lib/lineageGraphModel';
import { layoutLineage } from '../lib/lineageLayout';
import { traceLineagePath } from '../lib/lineageInteraction';
import { useLineageViewport } from '../hooks/useLineageViewport';
import { LINEAGE_FIT_MAX_ZOOM } from '../lib/lineageInitialViewport';
import { useLocalizedMemo } from '../i18n/useLocalizedMemo';
import { lineageNodeKindLabels, lineageRelationLabels, text } from '../i18n/catalog';
import { lineageText } from '../i18n/lineage';
import { LineageFlowNode as FlowNode } from './LineageFlowNode';
import { LineageFlowEdge as FlowEdge } from './LineageFlowEdge';

const nodeTypes = { lineage: FlowNode };
const edgeTypes = { lineage: FlowEdge };
// 数百の項目の図でも、［全体を表示］で全体が枠に収まる倍率まで縮められるようにする。
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 2;
// ［全体を表示］の余白と、小さな図を大きくしすぎない上限。開いた直後の全体表示と同じ上限。
const WHOLE_GRAPH_FIT_VIEW = { padding: 0.1, maxZoom: LINEAGE_FIT_MAX_ZOOM, minZoom: MIN_ZOOM };
// 概観に切り替えるしきい値はmado S3 Data Catalogに合わせる。
const MINIMAP_NODE_THRESHOLD = 8;
// 全体図の大きさ（画面のpx）。広い画面は図の右の列、狭い画面は図の下の行に置く。
const WIDE_MINIMAP_SIZE = { width: 200, height: 150 };
const NARROW_MINIMAP_SIZE = { width: 160, height: 96 };
const BACKGROUND_DOT_GAP = 22;
const BACKGROUND_DOT_SIZE = 1;
// markerを別にし、強調した線の矢印も線と同じテーマの色になるようにする。
const PATH_MARKER_COLOR = 'var(--link)';

function Canvas({
  graph,
  startNodeId,
  selectedId,
  direction,
  isNarrow,
  onSelect,
  onClearSelection,
}: LineageCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => layoutLineage(toLineageFlowElements({ graph })), [graph]);
  const graphKey = JSON.stringify([graph.nodes.map((node) => node.id), graph.edges]);
  useLineageViewport({ graphKey, layout, startNodeId, selectedId });
  const elements = useLocalizedMemo(() => {
    const path = selectedId ? traceLineagePath({ ...layout, selectedId, direction }) : null;
    return {
      nodes: layout.nodes.map((node) => ({
        ...node,
        selected: node.id === selectedId,
        ariaLabel: `${lineageNodeKindLabels[node.data.node.kind]}: ${node.data.node.label}`,
        className: path
          ? path.nodeIds.has(node.id)
            ? 'lineage-flow-node--path'
            : 'lineage-flow-node--muted'
          : undefined,
      })),
      edges: layout.edges.map((edge) => {
        const onPath = path?.edgeIds.has(edge.id) ?? false;
        return {
          ...edge,
          ariaLabel: lineageRelationLabels[edge.data!.relation] ?? edge.data!.relation,
          className: path
            ? onPath
              ? 'lineage-flow-edge--path'
              : 'lineage-flow-edge--muted'
            : undefined,
          markerEnd:
            onPath && typeof edge.markerEnd === 'object'
              ? { ...edge.markerEnd, color: PATH_MARKER_COLOR }
              : edge.markerEnd,
        };
      }),
    };
  }, [layout, selectedId, direction]);
  const ariaLabels = useLocalizedMemo(
    () => ({
      'controls.ariaLabel': lineageText.lineageGraphControls,
      'controls.zoomIn.ariaLabel': lineageText.lineageZoomIn,
      'controls.zoomOut.ariaLabel': lineageText.lineageZoomOut,
      'controls.fitView.ariaLabel': lineageText.lineageZoomFit,
      'minimap.ariaLabel': lineageText.lineageOverview,
      'node.a11yDescription.default': lineageText.lineageNodeHelp,
      'node.a11yDescription.keyboardDisabled': lineageText.lineageNodeHelp,
      'edge.a11yDescription.default': lineageText.lineageRelationHelp,
    }),
    [],
  );

  function changeSelection(changes: NodeChange<LineageFlowNode>[]) {
    const selections = changes.filter((change) => change.type === 'select');
    const selected = selections.findLast((change) => change.selected);
    if (selected) onSelect(selected.id);
    else if (selections.some((change) => change.id === selectedId)) onClearSelection();
  }

  const minimapSize = isNarrow ? NARROW_MINIMAP_SIZE : WIDE_MINIMAP_SIZE;
  return (
    <div
      ref={canvasRef}
      className="lineage-canvas"
      role="group"
      aria-label={text.lineage}
      style={{ '--lineage-content-height': `${layout.height}px` } as CSSProperties}
    >
      <div className="lineage-canvas-pane">
        <ReactFlow<LineageFlowNode>
          key={graphKey}
          {...elements}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodeClick={(_, node) => onSelect(node.id)}
          onPaneClick={onClearSelection}
          onNodesChange={changeSelection}
          nodesConnectable={false}
          nodesDraggable={false}
          edgesFocusable={false}
          edgesReconnectable={false}
          deleteKeyCode={null}
          defaultMarkerColor={null}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          ariaLabelConfig={ariaLabels}
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={BACKGROUND_DOT_GAP}
            size={BACKGROUND_DOT_SIZE}
          />
          <Controls showInteractive={false} fitViewOptions={WHOLE_GRAPH_FIT_VIEW} />
          <ZoomVariable canvasRef={canvasRef} />
        </ReactFlow>
      </div>
      {elements.nodes.length > MINIMAP_NODE_THRESHOLD && (
        // 図の上に重ねるとカードを隠すので、図の外の列（狭い画面では行）に置く。同じ
        // ReactFlowProviderの中なので、図の表示位置を読み、ドラッグで図を動かせる。
        <div className="lineage-canvas-overview">
          <MiniMap<LineageFlowNode>
            pannable
            zoomable
            style={minimapSize}
            nodeClassName={(node) => `lineage-minimap-node--${node.data.node.kind}`}
          />
        </div>
      )}
    </div>
  );
}

/**
 * 図の今の倍率を枠の`--lineage-zoom`に書く。線の太さを画面の上で保つのに使う（styles/lineage.css）。
 * 倍率は拡大・移動のたびに変わるので、図全体を描き直さず、枠の変数だけを書き換える。
 */
function ZoomVariable({ canvasRef }: { canvasRef: RefObject<HTMLDivElement | null> }) {
  const zoom = useStore((state) => state.transform[2]);
  useLayoutEffect(() => {
    canvasRef.current?.style.setProperty('--lineage-zoom', String(zoom));
  }, [canvasRef, zoom]);
  return null;
}

export function LineageCanvas(props: LineageCanvasProps) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
