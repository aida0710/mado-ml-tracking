import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Plus } from 'lucide-react';
import { RUN_COMPARISON_MAX_RUNS, RUN_COMPARISON_MIN_RUNS } from '@mmt/contracts';
import { useProject } from '../hooks/useProject';
import { useRunComparison } from '../hooks/useRunComparison';
import { trackingApi } from '../api/tracking';
import { Empty, Resource } from '../components/Feedback';
import { PageHeader } from '../components/PageHeader';
import { ProjectBreadcrumb } from '../components/ProjectBreadcrumb';
import { MediaCompare } from '../components/media/MediaCompare';
import { RunAnalysisPanel } from '../components/analysis/RunAnalysisPanel';
import { ArtifactCompare } from '../components/ArtifactCompare';
import { AddComparisonRunsDialog } from '../components/comparison/AddComparisonRunsDialog';
import { ComparisonDetails } from '../components/comparison/ComparisonDetails';
import { Tabs } from '../components/Tabs';
import { chooseBaselineRunId, isComparableRunCount, parseComparedRunIds } from '../lib/comparisonRows';
import { remainingComparisonSlots, withComparedRuns, withoutComparedRun } from '../lib/comparisonRunSelection';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

// URLのパラメータ。基準を含む比較をリンクで共有できるようにする。
const RUNS_PARAM = 'runs';
const BASELINE_PARAM = 'baseline';
const TAB_PARAM = 'tab';
const compareTabs = ['details', 'artifacts', 'media', 'analysis'] as const;
type CompareTab = (typeof compareTabs)[number];
const compareTabLabels: Record<CompareTab, string> = {
  get details() { return text.details; },
  get artifacts() { return text.artifacts; },
  get media() { return text.mediaTab; },
  get analysis() { return text.analysisTab; },
};

export function ComparePage() {
  useLocale();
  const { project } = useProject();
  const [params, setParams] = useSearchParams();
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [isAddingRuns, setAddingRuns] = useState(false);
  const tab = compareTabs.find((key) => key === params.get(TAB_PARAM)) ?? 'details';
  const runIds = parseComparedRunIds(params.get(RUNS_PARAM));
  const baselineRunId = chooseBaselineRunId(runIds, params.get(BASELINE_PARAM));
  const comparison = useRunComparison({
    projectId: project.id,
    runIds,
    baselineRunId,
  });
  const experimentIds = [...new Set(comparison.value?.runs.map((run) => run.experimentId) ?? [])];
  const canAddRuns = remainingComparisonSlots(runIds.length) > 0;

  function updateParam(name: string, value: string | null) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace: true },
    );
  }
  // 比べるRunの組を変えるのは別の比較を開くことなので、履歴に残して［戻る］で元の組に戻れるようにする。
  function changeComparedRuns(nextRunIds: string[]) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.set(RUNS_PARAM, nextRunIds.join(','));
      if (!chooseBaselineRunId(nextRunIds, previous.get(BASELINE_PARAM))) next.delete(BASELINE_PARAM);
      return next;
    });
  }

  return (
    <section className="page">
      <PageHeader
        title={text.compare}
        eyebrow={<ProjectBreadcrumb parents={[{ to: `/projects/${project.id}/experiments`, label: text.experiments }]} />}
        actions={
          <>
            <button
              type="button"
              className="button"
              disabled={!canAddRuns}
              title={canAddRuns ? undefined : textTemplates.comparisonRunLimit(0, RUN_COMPARISON_MAX_RUNS)}
              onClick={() => setAddingRuns(true)}
            >
              <Plus size={15} aria-hidden />
              {text.comparisonAddRuns}
            </button>
            {isComparableRunCount(runIds.length) && (
              <a
                className="button"
                href={trackingApi.runComparisonCsvUrl(project.id, {
                  runIds,
                  baselineRunId,
                })}
                download
              >
                <Download size={15} aria-hidden />
                {text.comparisonDownloadCsv}
              </a>
            )}
          </>
        }
      />
      <Tabs
        tabs={compareTabs.map((key) => ({ key, label: compareTabLabels[key] }))}
        selected={tab}
        onSelect={(key) => updateParam(TAB_PARAM, key === 'details' ? null : key)}
        panelId="compare-tab-panel"
      />
      <div id="compare-tab-panel" role="tabpanel">
        {!isComparableRunCount(runIds.length) ? (
          <Empty>
            {textTemplates.comparisonRunCountOutOfRange(
              RUN_COMPARISON_MIN_RUNS,
              RUN_COMPARISON_MAX_RUNS,
            )}
          </Empty>
        ) : tab === 'media' ? (
          <MediaCompare projectId={project.id} runIds={runIds} />
        ) : tab === 'analysis' ? (
          <RunAnalysisPanel projectId={project.id} runSet={{ runIds }} />
        ) : (
          <Resource query={comparison}>
            {(value) =>
              tab === 'artifacts' ? (
                <ArtifactCompare projectId={project.id} runs={value.runs} />
              ) : (
                <ComparisonDetails
                  projectId={project.id}
                  comparison={value}
                  onlyDifferences={onlyDifferences}
                  onOnlyDifferencesChange={setOnlyDifferences}
                  onBaselineChange={(runId) => updateParam(BASELINE_PARAM, runId)}
                  onRemoveRun={(runId) => changeComparedRuns(withoutComparedRun(runIds, runId))}
                />
              )
            }
          </Resource>
        )}
      </div>
      {isAddingRuns && (
        <AddComparisonRunsDialog
          projectId={project.id}
          comparedRunIds={runIds}
          experimentIds={experimentIds}
          onClose={() => setAddingRuns(false)}
          onAdd={(addedRunIds) => {
            setAddingRuns(false);
            changeComparedRuns(withComparedRuns(runIds, addedRunIds));
          }}
        />
      )}
    </section>
  );
}
