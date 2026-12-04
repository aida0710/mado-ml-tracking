import { useState } from 'react';
import type { Run } from '@mmt/contracts';
import { useTrainingDataStages } from '../hooks/useTrainingDataStages';
import { TrainingDataStageDialog } from '../dialogs/TrainingDataStageDialog';
import { isTerminalRun } from '../lib/runOutputRegistrationState';
import { trainingDataTimeline } from '../lib/trainingDataTimeline';
import { DataTable } from './DataTable';
import { DatasetVersionNameLinks } from './DatasetVersionNameLinks';
import { Resource } from './Feedback';
import { trainingText, trainingTextTemplates } from '../i18n/training';
import { useLocale } from '../i18n/useLocale';

/**
 * Runの［学習データの履歴］のタブ。stepごとに使ったデータセットの構成を並べる。構成の選び方の説明は
 * 記録のダイアログにあるので、ここには表と、記録できる人への［データの変更を記録］だけを置く。
 */
export function TrainingDataStagesPanel({
  run,
  canRecord,
  onSaved,
}: {
  run: Run;
  canRecord: boolean;
  onSaved: () => void;
}) {
  useLocale();
  const history = useTrainingDataStages(run);
  const [open, setOpen] = useState(false);
  const emptyMessage = canRecord
    ? trainingText.trainingDataEmptyRecordHint
    : isTerminalRun(run)
      ? trainingText.trainingDataEmpty
      : trainingText.trainingDataEmptySdkHint;
  return (
    <section aria-label={trainingText.trainingData}>
      {canRecord && (
        <div className="section-actions">
          <button className="button" onClick={() => setOpen(true)}>
            {trainingText.recordTrainingData}
          </button>
        </div>
      )}
      <Resource query={history}>
        {(page) => (
          <DataTable
            items={trainingDataTimeline(page)}
            empty={emptyMessage}
            rowKey={(entry) => entry.id}
            columns={[
              {
                key: 'step',
                label: trainingText.trainingDataStartStep,
                render: (entry) => (
                  <>
                    <span className="mono">
                      {trainingTextTemplates.trainingDataFromStep(entry.startStep)}
                    </span>
                    {entry.initial && <p className="muted">{trainingText.trainingDataInitial}</p>}
                  </>
                ),
              },
              {
                key: 'datasets',
                label: trainingText.trainingDataConfiguration,
                render: (entry) => datasetVersionLinks(run.projectId, entry.inputDatasetVersionIds),
              },
              {
                key: 'added',
                label: trainingText.trainingDataAdded,
                render: (entry) => datasetVersionLinks(run.projectId, entry.addedDatasetVersionIds),
              },
              {
                key: 'removed',
                label: trainingText.trainingDataRemoved,
                render: (entry) => datasetVersionLinks(run.projectId, entry.removedDatasetVersionIds),
              },
              {
                key: 'note',
                label: trainingText.trainingDataNote,
                render: (entry) => entry.note ?? '—',
              },
            ]}
          />
        )}
      </Resource>
      {open && history.value && (
        <TrainingDataStageDialog
          run={run}
          history={history.value}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            history.reload();
            onSaved();
          }}
        />
      )}
    </section>
  );
}

// 追加・外したデータセットの無い行も、ほかの空の項目と同じ「—」にする。
function datasetVersionLinks(projectId: string, versionIds: string[]) {
  return versionIds.length ? <DatasetVersionNameLinks projectId={projectId} versionIds={versionIds} /> : '—';
}
