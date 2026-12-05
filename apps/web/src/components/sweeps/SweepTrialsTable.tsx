import { useState } from 'react';
import { sortTrials, type SweepTrialOrder } from '../../lib/sweepTrials';
import { ListFilterBar, ListFilterSelect } from '../ListFilters';
import { ResponsiveTable } from '../ResponsiveTable';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';
import { sweepTrialColumns, type SweepTrialTableInput } from './sweepTrialColumns';

/** 試行ごとに1行。パラメータ、目的値、状態、実行したRun/Job。 */
export function SweepTrialsTable({
  projectId,
  trials,
  objective,
  bestTrialId,
}: SweepTrialTableInput) {
  useLocale();
  const [order, setOrder] = useState<SweepTrialOrder>('trial_index');
  return (
    <div className="sweep-trials" data-testid="sweep-trials">
      <ListFilterBar label={text.sweepTrialsOrder}>
        <ListFilterSelect<SweepTrialOrder>
          label={text.sort}
          value={order}
          options={[
            { value: 'trial_index', label: text.sweepSortByTrial },
            { value: 'objective', label: text.sweepSortByObjective },
          ]}
          onChange={(value) => setOrder(value || 'trial_index')}
        />
      </ListFilterBar>
      <ResponsiveTable
        rows={sortTrials(trials, order, objective.goal)}
        rowKey={(trial) => trial.id}
        empty={text.sweepNoTrials}
        columns={sweepTrialColumns({ projectId, trials, objective, bestTrialId })}
      />
    </div>
  );
}
