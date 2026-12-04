import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { RUN_COMPARISON_MIN_RUNS, type Run } from '@mmt/contracts';
import { RunStatusBadge } from '../runs/RunStatusBadge';
import { formatValue } from '../../lib/format';
import { formatDelta, formatRelativeDelta } from '../../lib/evaluationComparisonDisplay';
import { canRemoveComparedRun } from '../../lib/comparisonRunSelection';
import {
  formatComparisonValue,
  sectionComparisonRows,
  type CollapsibleRowGroup,
  type ComparisonRowGroup,
  type ComparisonTableRow,
} from '../../lib/comparisonRows';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';

const rowGroupLabels: Record<ComparisonRowGroup, string> = {
  get modelVersion() { return text.comparisonModelVersion; },
  get datasetVersions() { return text.comparisonDatasetVersions; },
  get params() { return text.parameters; },
  get metrics() { return text.metrics; },
  get systemMetrics() { return text.systemMetrics; },
  get tags() { return text.tags; },
  get internalTags() { return text.comparisonInternalTags; },
};

/**
 * Runを列、パラメータ・メトリクス・タグを行にした比較表。列の見出しからRunを比較から外せる。
 * システムメトリクスと内部のタグは、開くまで行の数だけを出す。
 */
export function ComparisonTable({
  projectId,
  runs,
  baselineRunId,
  rows,
  onRemoveRun,
}: {
  projectId: string;
  runs: Run[];
  baselineRunId: string | null;
  rows: ComparisonTableRow[];
  onRemoveRun: (runId: string) => void;
}) {
  useLocale();
  const [expandedGroups, setExpandedGroups] = useState<readonly CollapsibleRowGroup[]>([]);
  const toggleGroup = (group: CollapsibleRowGroup) =>
    setExpandedGroups((expanded) =>
      expanded.includes(group) ? expanded.filter((item) => item !== group) : [...expanded, group],
    );
  const canRemove = canRemoveComparedRun(runs.length);
  return (
    <div className="table-scroll">
      <table className="comparison-table">
        <thead>
          <tr>
            <th>{text.details}</th>
            {runs.map((run) => {
              const removeLabel = textTemplates.comparisonRemoveRun(run.name);
              return (
                <th key={run.id}>
                  <span className="comparison-run-heading">
                    <Link to={`/projects/${projectId}/runs/${run.id}`}>{run.name}</Link>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={removeLabel}
                      title={canRemove ? removeLabel : textTemplates.comparisonMinimumRuns(RUN_COMPARISON_MIN_RUNS)}
                      disabled={!canRemove}
                      onClick={() => onRemoveRun(run.id)}
                    >
                      <X size={14} aria-hidden />
                    </button>
                  </span>
                  {run.id === baselineRunId && <small>{text.comparisonBaselineMarker}</small>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          <StatusRow runs={runs} />
          {sectionComparisonRows(rows).map((section) => {
            const group = section.collapsibleGroup;
            const isOpen = group === null || expandedGroups.includes(group);
            return (
              <Fragment key={`${group ?? 'rows'}:${section.rows[0]!.id}`}>
                {group && (
                  <tr className="comparison-group-toggle">
                    <th colSpan={runs.length + 1} scope="rowgroup">
                      <button type="button" className="link-button" aria-expanded={isOpen} onClick={() => toggleGroup(group)}>
                        {isOpen ? <ChevronDown size={15} aria-hidden /> : <ChevronRight size={15} aria-hidden />}
                        {textTemplates.comparisonRowGroupToggle(rowGroupLabels[group], section.rows.length)}
                      </button>
                    </th>
                  </tr>
                )}
                {isOpen &&
                  section.rows.map((row) => (
                    <ComparisonRow key={row.id} row={row} runs={runs} baselineRunId={baselineRunId} />
                  ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ComparisonRow({
  row,
  runs,
  baselineRunId,
}: {
  row: ComparisonTableRow;
  runs: Run[];
  baselineRunId: string | null;
}) {
  useLocale();
  return (
    <tr>
      <th>
        <small>{rowGroupLabels[row.group]}</small>
        {row.key}
      </th>
      {row.values.map((value, index) => (
        <td key={runs[index]!.id} className="mono" title={formatValue(value)}>
          {formatComparisonValue(row, value)}
          {row.deltas && runs[index]!.id !== baselineRunId && (
            <small>
              {formatDelta(row.deltas[index]!.delta)} ({formatRelativeDelta(row.deltas[index]!.relativeDelta)})
            </small>
          )}
        </td>
      ))}
    </tr>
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
