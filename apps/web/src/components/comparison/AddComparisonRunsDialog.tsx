import { useId, useState } from 'react';
import { RUN_COMPARISON_MAX_RUNS } from '@mmt/contracts';
import { useComparisonRunCandidates } from '../../hooks/useComparisonRunCandidates';
import { remainingComparisonSlots } from '../../lib/comparisonRunSelection';
import { formatDate } from '../../lib/format';
import { Dialog } from '../Dialog';
import { ErrorNotice, Loading } from '../Feedback';
import { RunStatusBadge } from '../runs/RunStatusBadge';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';
import { joinSentences } from '../../i18n/textJoining';

/**
 * 比較の画面から、比べるRunを足す。比べているRunと同じ実験のRunを名前で探してチェックし、
 * 比べられる上限までまとめて足す。
 */
export function AddComparisonRunsDialog({
  projectId,
  comparedRunIds,
  experimentIds,
  onAdd,
  onClose,
}: {
  projectId: string;
  comparedRunIds: readonly string[];
  /** 比べているRunの実験。空ならProject全体から探す（比べているRunがまだ読めないとき）。 */
  experimentIds: readonly string[];
  onAdd: (runIds: string[]) => void;
  onClose: () => void;
}) {
  useLocale();
  const id = useId();
  const [name, setName] = useState('');
  const [selectedRunIds, setSelectedRunIds] = useState<string[]>([]);
  const candidates = useComparisonRunCandidates({ projectId, experimentIds, comparedRunIds, name });
  const remaining = remainingComparisonSlots(comparedRunIds.length);
  const isFull = selectedRunIds.length >= remaining;
  const toggle = (runId: string) =>
    setSelectedRunIds((selected) =>
      selected.includes(runId) ? selected.filter((selectedRunId) => selectedRunId !== runId) : [...selected, runId],
    );
  const scope = experimentIds.length ? text.comparisonAddRunsFromExperiments : text.comparisonAddRunsFromProject;
  return (
    <Dialog title={text.comparisonAddRunsTitle} onClose={onClose}>
      <form
        className="comparison-add-runs"
        onSubmit={(event) => {
          event.preventDefault();
          onAdd(selectedRunIds);
        }}
      >
        <p className="muted" id={`${id}-hint`}>
          {joinSentences([scope, textTemplates.comparisonRunLimit(remaining - selectedRunIds.length, RUN_COMPARISON_MAX_RUNS)])}
        </p>
        <div className="field">
          <label htmlFor={`${id}-name`}>{text.comparisonRunNameFilter}</label>
          <input
            id={`${id}-name`}
            type="search"
            value={name}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <ErrorNotice message={candidates.error} retry={candidates.reload} />
        {!candidates.value ? (
          candidates.error ? null : <Loading />
        ) : candidates.value.length === 0 ? (
          <p className="muted">{text.comparisonNoRunCandidates}</p>
        ) : (
          <ul className="comparison-run-candidates" aria-describedby={`${id}-hint`}>
            {candidates.value.map((run) => {
              const isChecked = selectedRunIds.includes(run.id);
              return (
                <li key={run.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={!isChecked && isFull}
                      onChange={() => toggle(run.id)}
                    />
                    <span className="comparison-run-candidate-name">{run.name}</span>
                    <RunStatusBadge run={run} />
                    <span className="muted">{formatDate(run.createdAt)}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        <footer>
          <button type="button" className="button" onClick={onClose}>
            {text.cancel}
          </button>
          <button className="button primary" disabled={selectedRunIds.length === 0}>
            {text.comparisonAddSelectedRuns}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
