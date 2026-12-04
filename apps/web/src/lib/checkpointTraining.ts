import { isTrainingRunKind, type Run, type TrainingDataStagePage } from '@mmt/contracts';
import type { TrainingContinuation } from '../types/trainingContinuation';
import type { FormValues } from '../types/form';
import type { CreateRun } from '../api/inputs';
import { initialLaunchValues } from './launchFormValues';
import { isReservedRunTagKey } from './reservedRunTags';
import { trainingTextTemplates } from '../i18n/training';

export function canContinueTraining(run: Pick<Run, 'kind' | 'codeVersionId'>): boolean {
  return isTrainingRunKind(run.kind) && Boolean(run.codeVersionId);
}

export function datasetVersionIdsAtStep(history: TrainingDataStagePage, step: number): string[] {
  return (
    history.items.findLast((stage) => stage.startStep <= step)?.inputDatasetVersionIds ??
    history.initialDatasetVersionIds
  );
}

export function checkpointTrainingValues(continuation: TrainingContinuation): FormValues {
  const environment = { ...continuation.run.environment };
  delete environment.resume;
  delete environment.runtime;
  // サーバーが付けたタグは自動実行やSweepの試行を表すので、独立した新しいRunには引き継がない。
  const tags = Object.fromEntries(
    Object.entries(continuation.run.tags).filter(([key]) => !isReservedRunTagKey(key)),
  );
  return {
    ...initialLaunchValues(continuation.run),
    name: trainingTextTemplates.continueTrainingName(
      continuation.run.name,
      continuation.checkpoint.step,
    ),
    inputDatasetVersionIds: continuation.inputDatasetVersionIds,
    environment: JSON.stringify(environment, null, 2),
    tags: JSON.stringify(tags, null, 2),
  };
}

export function pinCheckpointTrainingInput(
  input: CreateRun,
  continuation?: TrainingContinuation,
): CreateRun {
  if (!continuation) return input;
  return {
    ...input,
    kind: continuation.run.kind,
    modelVersionId: continuation.run.modelVersionId ?? undefined,
    resumeCheckpointId: continuation.checkpoint.id,
    parentRunId: continuation.run.id,
  };
}
