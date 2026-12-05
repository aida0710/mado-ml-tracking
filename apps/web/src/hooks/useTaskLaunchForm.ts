import { useState } from 'react';
import type { ComputeTarget, ExperimentTask, ExecutionMode } from '@mmt/contracts';
import type { ExecutionCatalog } from '../types/executionCatalog';
import type { FormValues } from '../types/form';
import { tasksApi } from '../api/tasks';
import { buildTaskLaunchInput, createTaskValues, updateTaskValues } from '../lib/taskInput';
import { allTaskFormFields } from '../lib/taskFormFields';
import { settleSoleCandidates } from '../lib/requiredSelect';
import { useMutation } from './useMutation';

export function useTaskLaunchForm({ projectId, task, initialMode, catalog, targets }: {
  projectId: string; task: ExperimentTask; initialMode: ExecutionMode;
  catalog: ExecutionCatalog; targets: ComputeTarget[];
}) {
  const mutation = useMutation();
  // コンピュータの候補が1つなら、それを選んでおく。
  const settle = (next: FormValues) =>
    settleSoleCandidates((filled) => allTaskFormFields({ values: filled, catalog, targets, launchOnly: true }), next);
  const [values, setValues] = useState<FormValues>(() => settle({ ...createTaskValues(task), parameters: '{}' }));
  const [mode, setMode] = useState(initialMode);
  function changeValues(next: FormValues) {
    const updated = updateTaskValues({ previous: values, next, catalog, targets });
    setValues(settle({ ...updated, codeVersionId: task.codeVersionId }));
    mutation.clearError();
  }
  function launch() {
    return mutation.run(() => tasksApi.launch(projectId, task.id,
      buildTaskLaunchInput({ task, mode, values, catalog, targets })));
  }
  return { ...mutation, values, mode, changeMode: setMode, changeValues, launch };
}
