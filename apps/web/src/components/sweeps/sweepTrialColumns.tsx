/** Sweepの試行の表の列。各試行の番号（Runへのリンク）、パラメータ、目的値、状態。 */
import { Link } from 'react-router-dom';
import type { SweepObjective, SweepTrial } from '@mmt/contracts';
import { formatNumber, formatValue } from '../../lib/format';
import { trialParameterNames } from '../../lib/sweepTrials';
import type { ResponsiveTableColumn } from '../ResponsiveTable';
import { SweepTrialStateBadge } from './SweepTrialStateBadge';
import { text, textTemplates } from '../../i18n/catalog';
import { formatNote } from '../../i18n/textJoining';

// サンプルした値は浮動小数点の桁をすべて持つ。有効数字6桁にして列を読みやすくする。
const formatParameter = (value: unknown) => (typeof value === 'number' ? formatNumber(value) : formatValue(value));

export interface SweepTrialTableInput {
  projectId: string;
  trials: SweepTrial[];
  objective: SweepObjective;
  bestTrialId: string | null;
}

/**
 * 試行の表の列。試行の番号をRunへのリンクにし、行ごとに同じ「開く」のリンクを並べない（Jobは
 * Runの画面から開ける）。狭い画面では、行に試行の番号、目的値、状態を残し、パラメータは行の
 * 下に開く。
 */
export function sweepTrialColumns({
  projectId,
  trials,
  objective,
  bestTrialId,
}: SweepTrialTableInput): ResponsiveTableColumn<SweepTrial>[] {
  const parameterColumns: ResponsiveTableColumn<SweepTrial>[] = trialParameterNames(trials).map((name) => ({
    key: `parameter:${name}`,
    header: <span className="mono">{name}</span>,
    className: 'mono',
    priority: 'secondary',
    render: (trial) => formatParameter(trial.parameters[name]),
  }));
  return [
    {
      key: 'trial',
      header: text.sweepTrialIndex,
      className: 'mono',
      priority: 'primary',
      render: (trial) => (
        <Link
          to={`/projects/${projectId}/runs/${trial.runId}`}
          aria-label={textTemplates.sweepTrialOpenRun(trial.trialIndex)}
        >
          {textTemplates.sweepTrialRunName(trial.trialIndex)}
        </Link>
      ),
    },
    ...parameterColumns,
    {
      key: 'objective',
      header: `${text.sweepObjectiveValue}${formatNote(objective.metric)}`,
      className: 'mono',
      priority: 'primary',
      render: (trial) => (
        <>
          {trial.objectiveValue === null ? '—' : formatNumber(trial.objectiveValue)}
          {trial.id === bestTrialId && <small className="sweep-best-marker">{text.sweepBestTrial}</small>}
        </>
      ),
    },
    {
      key: 'state',
      header: text.status,
      priority: 'primary',
      render: (trial) => (
        <>
          <SweepTrialStateBadge trial={trial} />
          {/* 早期打ち切りはSweepが停止を要求したものなので、その印で足りる。 */}
          {trial.jobCancelRequested && trial.state !== 'early_stopped' && <small>{text.cancelRequested}</small>}
        </>
      ),
    },
  ];
}
