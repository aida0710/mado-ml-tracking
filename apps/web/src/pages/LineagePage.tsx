import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { trackingApi } from '../api/tracking';
import { useProject } from '../hooks/useProject';
import { useQuery } from '../hooks/useQuery';
import { PageHeader } from '../components/PageHeader';
import { Loading, Resource } from '../components/Feedback';
import { LineageGraph } from '../components/LineageGraph';
import { useLineageNewestRuns } from '../hooks/useLineageNewestRuns';
import { focusLineage, LINEAGE_FOCUS_PARAMETER } from '../lib/lineageFocus';
import { lineageStartNodeId } from '../lib/lineageStartNode';
import { withoutUnrelatedNodes } from '../lib/lineageUnrelated';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { lineageText, lineageTextTemplates } from '../i18n/lineage';

// 前後それぞれ2つの関係をたどれば、データからそのRunを経て、Runが作ったモデルまで届く。
const FOCUS_DEPTH = 2;

export function LineagePage() {
  useLocale();
  const { project } = useProject();
  const [params, setParams] = useSearchParams();
  const focusId = params.get(LINEAGE_FOCUS_PARAMETER);
  const [showsUnrelated, setShowsUnrelated] = useState(false);
  const graph = useQuery({ key: `${project.id}:lineage`, load: (signal) =>
    trackingApi.lineage(project.id, signal),
  });
  // 全体の図は、開いた直後に新しいRunのまわりを見せる。読めなくても図は出す（左上から見せる）。
  const newestRuns = useLineageNewestRuns(project.id, !focusId);
  const isWaitingForNewestRuns = !focusId && newestRuns.value === undefined && !newestRuns.error;
  function showWholeGraph() {
    setParams((previous) => {
      const updated = new URLSearchParams(previous);
      updated.delete(LINEAGE_FOCUS_PARAMETER);
      return updated;
    });
  }
  return (
    <section className="page lineage-page">
      <PageHeader
        title={text.lineage}
        eyebrow={project.name}
        actions={
          <button className="icon-button" aria-label={text.refresh} onClick={graph.reload}>
            <RefreshCw size={17} />
          </button>
        }
      />
      <Resource query={graph}>
        {(value) => {
          // 起点が分かってから図を描く。先に描くと、起点が届いたときに表示が跳ぶ。
          if (isWaitingForNewestRuns) return <Loading />;
          const isModelFocus = value.nodes.some((node) => node.id === focusId && node.kind === 'modelVersion');
          const focused = focusId ? focusLineage(value, {
            nodeId: focusId,
            ...(isModelFocus ? {} : { depth: FOCUS_DEPTH }),
          }) : null;
          const focusNode = focused?.nodes.find((node) => node.id === focusId);
          const related = withoutUnrelatedNodes(value);
          const whole = showsUnrelated ? value : related.graph;
          return (
            <>
              {focusId && (
                <div className="notice lineage-focus-notice" role="status" data-testid="lineage-focus">
                  <span>
                    {focusNode
                      ? isModelFocus
                        ? lineageTextTemplates.lineageModelFocused(focusNode.label)
                        : lineageTextTemplates.lineageFocused(focusNode.label, FOCUS_DEPTH)
                      : lineageText.lineageFocusMissing}
                  </span>
                  <button type="button" className="button small" onClick={showWholeGraph}>
                    {lineageText.lineageShowWhole}
                  </button>
                </div>
              )}
              {!focused && related.unrelatedCount > 0 && (
                <div className="notice lineage-focus-notice" role="status" data-testid="lineage-unrelated">
                  <span>
                    {showsUnrelated
                      ? lineageTextTemplates.lineageUnrelatedShown(related.unrelatedCount)
                      : lineageTextTemplates.lineageUnrelatedHidden(related.unrelatedCount)}
                  </span>
                  <button type="button" className="button small" onClick={() => setShowsUnrelated((shown) => !shown)}>
                    {showsUnrelated ? lineageText.lineageHideUnrelated : lineageText.lineageShowUnrelated}
                  </button>
                </div>
              )}
              <LineageGraph key={`${project.id}:${focusId ?? ''}:${showsUnrelated}`} graph={focused ?? whole}
                projectId={project.id} initialSelectedNodeId={focused ? focusId : null}
                startNodeId={focused ? null : lineageStartNodeId(whole, newestRuns.value ?? [])} />
            </>
          );
        }}
      </Resource>
    </section>
  );
}
