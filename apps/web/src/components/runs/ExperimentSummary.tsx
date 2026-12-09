import type { Experiment } from '@mmt/contracts';
import { CopyableValue } from '../CopyableValue';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';
import { ExperimentTagBadges } from './ExperimentTagBadges';

/** 選んだExperimentの見出しの下に出す、ID・タグ・説明。 */
export function ExperimentSummary({ experiment }: { experiment: Experiment }) {
  useLocale();
  return (
    <span className="experiment-summary">
      <CopyableValue label={text.experimentId} value={experiment.id} compact />
      <ExperimentTagBadges tags={experiment.tags} />
      {experiment.description && (
        <span className="experiment-summary-description">{experiment.description}</span>
      )}
    </span>
  );
}
