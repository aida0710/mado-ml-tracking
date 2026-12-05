import { useId } from 'react';
import type { RunComparison } from '@mmt/contracts';
import { Empty } from '../Feedback';
import { ListFilterBar, ListFilterCheckbox, ListFilterSelect } from '../ListFilters';
import { buildComparisonTableRows, filterComparisonRows } from '../../lib/comparisonRows';
import { useDatasetVersionRunNames } from '../../hooks/useDatasetVersionRunNames';
import { ComparisonCharts } from './ComparisonCharts';
import { ComparisonTable } from './ComparisonTable';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

/**
 * 比較の画面の［詳細］。比べたいのは値の差なので、比較表を先に出し、メトリクスの図はその下に
 * 置く（図は1枚が大きく、上に置くと表が画面の外へ押し出される）。
 */
export function ComparisonDetails({
  projectId,
  comparison,
  onlyDifferences,
  onOnlyDifferencesChange,
  onBaselineChange,
  onRemoveRun,
}: {
  projectId: string;
  comparison: RunComparison;
  onlyDifferences: boolean;
  onOnlyDifferencesChange: (onlyDifferences: boolean) => void;
  onBaselineChange: (runId: string | null) => void;
  onRemoveRun: (runId: string) => void;
}) {
  useLocale();
  const chartsHeadingId = useId();
  const { runs, baselineRunId } = comparison;
  // 評価データセットが推論の出力（`run-<Run id>`のバージョン）なら、それを作ったRunの名前で呼ぶ。
  // 作ったRunは比べているRunとは別なので、ここで読む。
  const runNames = useDatasetVersionRunNames(
    projectId,
    comparison.datasetVersions.map((version) => version.version),
  );
  const rows = filterComparisonRows(buildComparisonTableRows(comparison, runNames), onlyDifferences);
  return (
    <>
      <ListFilterBar label={text.comparisonFilters}>
        <ListFilterSelect<string>
          label={text.comparisonBaselineRun}
          value={baselineRunId ?? ''}
          options={[
            { value: '', label: text.comparisonNoBaseline },
            ...runs.map((run) => ({ value: run.id, label: run.name })),
          ]}
          onChange={(runId) => onBaselineChange(runId || null)}
        />
        <ListFilterCheckbox
          label={text.comparisonOnlyDifferences}
          checked={onlyDifferences}
          onChange={onOnlyDifferencesChange}
        />
      </ListFilterBar>
      <ComparisonTable
        projectId={projectId}
        runs={runs}
        baselineRunId={baselineRunId}
        rows={rows}
        onRemoveRun={onRemoveRun}
      />
      {onlyDifferences && !rows.length && <Empty>{text.comparisonNoDifferences}</Empty>}
      <section className="comparison-charts" aria-labelledby={chartsHeadingId}>
        <h2 id={chartsHeadingId}>{text.comparisonCharts}</h2>
        <ComparisonCharts projectId={projectId} runs={runs} />
      </section>
    </>
  );
}
