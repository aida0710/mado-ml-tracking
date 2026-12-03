import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import {
  RUN_COMPARISON_MAX_RUNS,
  RUN_COMPARISON_MIN_RUNS,
  type Run,
  type RunComparison,
} from '@mmt/contracts';
import { useProject } from '../hooks/useProject';
import { useRunComparison } from '../hooks/useRunComparison';
import { trackingApi } from '../api/tracking';
import { Empty, Loading, Resource } from '../components/Feedback';
import { PageHeader } from '../components/PageHeader';
import { ProjectBreadcrumb } from '../components/ProjectBreadcrumb';
import { ChartPanelGrid } from '../components/charts/ChartPanelGrid';
import { MediaCompare } from '../components/media/MediaCompare';
import { RunAnalysisPanel } from '../components/analysis/RunAnalysisPanel';
import { useChartDistributionOptions } from '../hooks/useChartDistributionOptions';
import { useChartPanelLayout } from '../hooks/useChartPanelLayout';
import { createDefaultLayout } from '../lib/chartPanelLayout';
import { getRunChartKeys } from '../lib/runChartKeys';
import { ArtifactCompare } from '../components/ArtifactCompare';
import { Tabs } from '../components/Tabs';
import { RunStatusBadge } from '../components/runs/RunStatusBadge';
import { formatValue } from '../lib/format';
import { formatDelta, formatRelativeDelta } from '../lib/evaluationComparisonDisplay';
import {
  buildComparisonTableRows,
  chooseBaselineRunId,
  filterComparisonRows,
  formatComparisonValue,
  isComparableRunCount,
  parseComparedRunIds,
  type ComparisonTableRow,
} from '../lib/comparisonRows';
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

const rowGroupLabels: Record<ComparisonTableRow['group'], string> = {
  get modelVersion() { return text.comparisonModelVersion; },
  get datasetVersions() { return text.comparisonDatasetVersions; },
  get params() { return text.parameters; },
  get metrics() { return text.metrics; },
  get tags() { return text.tags; },
};

export function ComparePage() {
  useLocale();
  const { project } = useProject();
  const [params, setParams] = useSearchParams();
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const tab = compareTabs.find((key) => key === params.get(TAB_PARAM)) ?? 'details';
  const runIds = parseComparedRunIds(params.get(RUNS_PARAM));
  const baselineRunId = chooseBaselineRunId(runIds, params.get(BASELINE_PARAM));
  const comparison = useRunComparison({
    projectId: project.id,
    runIds,
    baselineRunId,
  });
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
  return (
    <section className="page">
      <PageHeader
        title={text.compare}
        eyebrow={<ProjectBreadcrumb parents={[{ to: `/projects/${project.id}/experiments`, label: text.experiments }]} />}
        actions={
          isComparableRunCount(runIds.length) && (
            <a
              className="button"
              href={trackingApi.runComparisonCsvUrl(project.id, {
                runIds,
                baselineRunId,
              })}
              download
            >
              <Download size={15} />
              {text.comparisonDownloadCsv}
            </a>
          )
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
                />
              )
            }
          </Resource>
        )}
      </div>
    </section>
  );
}

function ComparisonDetails({
  projectId,
  comparison,
  onlyDifferences,
  onOnlyDifferencesChange,
  onBaselineChange,
}: {
  projectId: string;
  comparison: RunComparison;
  onlyDifferences: boolean;
  onOnlyDifferencesChange: (onlyDifferences: boolean) => void;
  onBaselineChange: (runId: string | null) => void;
}) {
  useLocale();
  const { runs, baselineRunId } = comparison;
  const rows = filterComparisonRows(buildComparisonTableRows(comparison), onlyDifferences);
  return (
    <>
      <ComparisonCharts projectId={projectId} runs={runs} />
      <div className="toolbar">
        <label className="toolbar-item">
          <span>{text.comparisonBaselineRun}</span>
          <select
            aria-label={text.comparisonBaselineRun}
            value={baselineRunId ?? ''}
            onChange={(event) => onBaselineChange(event.target.value || null)}
          >
            <option value="">{text.comparisonNoBaseline}</option>
            {runs.map((run) => (
              <option key={run.id} value={run.id}>
                {run.name}
              </option>
            ))}
          </select>
        </label>
        <label className="toolbar-item">
          <input
            type="checkbox"
            checked={onlyDifferences}
            onChange={(event) => onOnlyDifferencesChange(event.target.checked)}
          />
          <span>{text.comparisonOnlyDifferences}</span>
        </label>
      </div>
      <div className="table-scroll">
        <table className="comparison-table">
          <thead>
            <tr>
              <th>{text.details}</th>
              {runs.map((run) => (
                <th key={run.id}>
                  <Link to={`/projects/${projectId}/runs/${run.id}`}>{run.name}</Link>
                  {run.id === baselineRunId && <small>{text.comparisonBaselineMarker}</small>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <StatusRow runs={runs} />
            {rows.map((row) => (
              <tr key={row.id}>
                <th>
                  <small>{rowGroupLabels[row.group]}</small>
                  {row.key}
                </th>
                {row.values.map((value, index) => (
                  <td key={runs[index]!.id} className="mono" title={formatValue(value)}>
                    {formatComparisonValue(row.group, value)}
                    {row.deltas && runs[index]!.id !== baselineRunId && (
                      <small>
                        {formatDelta(row.deltas[index]!.delta)} (
                        {formatRelativeDelta(row.deltas[index]!.relativeDelta)})
                      </small>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {onlyDifferences && !rows.length && <Empty>{text.comparisonNoDifferences}</Empty>}
    </>
  );
}

function StatusRow({ runs }: { runs: Run[] }) {
  useLocale();
  return (
    <tr>
      <th>{text.status}</th>
      {runs.map((run) => (
        <td key={run.id}>
          <RunStatusBadge run={run} />
        </td>
      ))}
    </tr>
  );
}

/**
 * 比べるすべてのRunをパネルごとに重ねて描く。パネルごとにRunをグループにできる。分布はRunごとの
 * 棒を並べ、分布のkeyが届くまでは既定の配置を作らない。
 */
function ComparisonCharts({ projectId, runs }: { projectId: string; runs: Run[] }) {
  useLocale();
  const keys = useMemo(() => getRunChartKeys(runs), [runs]);
  const selection = useMemo(() => ({ runIds: runs.map((run) => run.id) }), [runs]);
  const live = runs.some((run) => run.status === 'running');
  const { distributions, distributionKeys, isLoading } = useChartDistributionOptions({
    projectId,
    selection,
    defaultCombine: 'none',
    live,
  });
  const defaultLayout = useMemo(
    () =>
      createDefaultLayout({
        metricKeys: keys.metricKeys,
        distributionKeys,
        createId: (index) => `default-${index}`,
      }),
    [keys.metricKeys, distributionKeys],
  );
  const { layout, isCustomized, updateLayout, resetLayout } = useChartPanelLayout(
    projectId,
    'compare',
    defaultLayout,
  );
  if (isLoading && !isCustomized) return <Loading />;
  return (
    <ChartPanelGrid
      projectId={projectId}
      layout={layout}
      source={selection}
      runLabels={Object.fromEntries(runs.map((run) => [run.id, run.name]))}
      live={live}
      metricKeys={keys.metricKeys}
      distributions={distributions}
      grouping={keys}
      onLayoutChange={updateLayout}
      {...(isCustomized ? { onResetLayout: resetLayout } : {})}
    />
  );
}
