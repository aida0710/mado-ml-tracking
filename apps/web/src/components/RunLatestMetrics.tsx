import { useMemo } from 'react';
import type { Run } from '@mmt/contracts';
import { DataTable, type TableColumn } from './DataTable';
import { useRunLatestMetricSteps } from '../hooks/useRunLatestMetricSteps';
import {
  formatLatestMetricValue,
  splitLatestMetrics,
  type LatestMetricRow,
} from '../lib/runLatestMetrics';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

// これより多いと図が画面の下へ押し出されるので、最初は畳んでおく。
const LATEST_METRICS_OPEN_LIMIT = 20;

/**
 * Runのメトリクスごとの最後の値（とそのstep）の表。図にカーソルを当てなくても数字で読めるよう、
 * Metricsのタブの先頭に置く。システムメトリクスは学習の値と分け、畳んだ表にする。
 */
export function RunLatestMetrics({ run }: { run: Run }) {
  useLocale();
  const { metricRows, systemMetricRows } = useMemo(
    () => splitLatestMetrics(run.latestMetrics),
    [run.latestMetrics],
  );
  const metricKeys = useMemo(() => metricRows.map((row) => row.key), [metricRows]);
  const steps = useRunLatestMetricSteps(run, metricKeys);
  if (!metricRows.length && !systemMetricRows.length) return null;
  const valueColumns: TableColumn<LatestMetricRow>[] = [
    { key: 'metric', label: text.latestMetricKey, className: 'mono', render: (row) => row.key },
    {
      key: 'value',
      label: text.latestMetricValue,
      className: 'mono',
      render: (row) => <span title={String(row.value)}>{formatLatestMetricValue(row)}</span>,
    },
  ];
  const stepColumn: TableColumn<LatestMetricRow> = {
    key: 'step',
    label: text.step,
    className: 'mono',
    // 系列のstepは有限な値の最後のstepなので、最後の値が非有限のときは別のstepを指してしまう。
    render: (row) => (typeof row.value === 'number' ? steps.value?.get(row.key) : undefined) ?? '—',
  };
  return (
    <section className="run-latest-metrics" aria-label={text.latestMetrics}>
      {metricRows.length > 0 && (
        <details open={metricRows.length <= LATEST_METRICS_OPEN_LIMIT}>
          <summary>{textTemplates.latestMetricCount(metricRows.length)}</summary>
          <DataTable items={metricRows} rowKey={(row) => row.key} columns={[...valueColumns, stepColumn]} />
        </details>
      )}
      {systemMetricRows.length > 0 && (
        // システムメトリクスのstepは取った回の番号で学習のstepと関係がないので、列に出さない。
        <details>
          <summary>{textTemplates.latestSystemMetricCount(systemMetricRows.length)}</summary>
          <DataTable items={systemMetricRows} rowKey={(row) => row.key} columns={valueColumns} />
        </details>
      )}
    </section>
  );
}
