import type { Experiment, Run } from '@mmt/contracts';
import { Link } from 'react-router-dom';
import { ResponsiveTable, type ResponsiveTableColumn } from '../ResponsiveTable';
import { RUN_LIST_PARAMS } from '../../lib/runListUrl';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

/**
 * 概要に出すRunの短い表。RunとそのExperimentは一覧ごとに同じで、時刻やエラーなど一覧ごとに違う列は
 * `columns`で受け取って後ろに並べる。
 */
export function OverviewRunTable({
  runs,
  experiments,
  columns,
  empty,
  label,
}: {
  runs: Run[];
  /** Experimentの名前を出すのに使う。届くまではidを出す。 */
  experiments: Experiment[] | undefined;
  columns: ResponsiveTableColumn<Run>[];
  empty: string;
  label: string;
}) {
  useLocale();
  const experimentName = (run: Run) =>
    experiments?.find((experiment) => experiment.id === run.experimentId)?.name ?? run.experimentId;
  return (
    <ResponsiveTable
      rows={runs}
      rowKey={(run) => run.id}
      empty={empty}
      label={label}
      columns={[
        {
          key: 'run',
          header: text.runName,
          priority: 'primary',
          className: 'overview-column-name',
          render: (run) => <Link to={`/projects/${run.projectId}/runs/${run.id}`}>{run.name}</Link>,
        },
        {
          key: 'experiment',
          header: text.overviewExperiment,
          priority: 'secondary',
          className: 'overview-column-name overview-column-experiment',
          render: (run) => (
            <Link
              to={`/projects/${run.projectId}/experiments?${RUN_LIST_PARAMS.experiment}=${run.experimentId}`}
            >
              {experimentName(run)}
            </Link>
          ),
        },
        ...columns,
      ]}
    />
  );
}
