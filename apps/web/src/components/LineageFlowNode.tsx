import { Handle, Position, type NodeProps } from '@xyflow/react';
import type { LineageFlowNode as FlowNode } from '../types/lineage';
import { shortenLineageLabel } from '../lib/lineageNodeLabel';
import { isJobStatus, JOB_STATUS_BADGE_CLASS } from '../lib/statusBadge';
import { useLocale } from '../i18n/useLocale';
import { lineageNodeKindLabels, text } from '../i18n/catalog';
import { lineageText } from '../i18n/lineage';

// 以前のグラフの読みやすいラベルの長さに合わせ、長い名前でも見分けに効く末尾を残す。
const NODE_LABEL_MAX_LENGTH = 28;

export function LineageFlowNode({ data, selected }: NodeProps<FlowNode>) {
  useLocale();
  const { node } = data;
  const status =
    node.status && Object.hasOwn(text, node.status)
      ? text[node.status as keyof typeof text]
      : node.status;
  return (
    <div className="lineage-node-card" data-kind={node.kind} data-selected={selected || undefined}>
      <Handle type="target" position={Position.Left} isConnectable={false} aria-hidden="true" />
      <div className="lineage-node-card__head">
        <span className="lineage-node-card__kind">{lineageNodeKindLabels[node.kind]}</span>
        {node.projectName && (
          <span className="status-badge status-neutral" title={lineageText.lineageOtherProject}>
            {node.projectName}
          </span>
        )}
        {status && node.status && (
          <span
            className={`status-badge ${isJobStatus(node.status) ? JOB_STATUS_BADGE_CLASS[node.status] : 'status-neutral'}`}
          >
            {status}
          </span>
        )}
      </div>
      {/* 名前もカードのほかの部分と同じく、押すと項目を選ぶ。画面へ移るのは選んだあとの［詳細を開く］。
          全体を縮めて見るとカードの大半が名前なので、名前をリンクにすると選ぶつもりで移ってしまう。 */}
      <span className="lineage-node-card__title" title={node.label}>
        {shortenLineageLabel(node.label, NODE_LABEL_MAX_LENGTH)}
      </span>
      <Handle type="source" position={Position.Right} isConnectable={false} aria-hidden="true" />
    </div>
  );
}
