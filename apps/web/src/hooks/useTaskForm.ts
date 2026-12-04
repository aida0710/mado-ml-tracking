import { useState } from 'react';
import type { CodeVersion, ComputeTarget, ExperimentTask } from '@mmt/contracts';
import type { ExecutionCatalog } from '../types/executionCatalog';
import type { FormValues } from '../types/form';
import { tasksApi } from '../api/tasks';
import { buildTaskInput, createTaskValues, updateTaskValues } from '../lib/taskInput';
import { allTaskFormFields } from '../lib/taskFormFields';
import { settleSoleCandidates } from '../lib/requiredSelect';
import { useMutation } from './useMutation';

export function useTaskForm({ projectId, task, experimentId, catalog, targets }: {
  projectId: string; task?: ExperimentTask; experimentId?: string;
  catalog: ExecutionCatalog; targets: ComputeTarget[];
}) {
  // 必須の選択欄（Experiment、コードバージョン）の候補が1つなら、それを選んでおく。
  const settle = (next: FormValues, current: ExecutionCatalog) => settleSoleCandidates(
    (filled) => allTaskFormFields({ values: filled, catalog: current, targets, isEditing: Boolean(task) }), next);
  const [values, setValues] = useState(() => settle(createTaskValues(task, experimentId), catalog));
  const [savedCodeVersions, setSavedCodeVersions] = useState<CodeVersion[]>([]);
  const mutation = useMutation();
  const currentCatalog = { ...catalog, codeVersions: [...new Map([
    ...catalog.codeVersions, ...savedCodeVersions,
  ].map((version) => [version.id, version])).values()] };
  function changeValues(next: FormValues) {
    setValues(settle(updateTaskValues({ previous: values, next, catalog: currentCatalog, targets }), currentCatalog));
    mutation.clearError();
  }
  function selectSavedCodeVersion(version: CodeVersion) {
    setSavedCodeVersions((previous) => [...previous, version]);
    const withVersion = { ...currentCatalog, codeVersions: [...currentCatalog.codeVersions, version] };
    setValues((previous) => settle(updateTaskValues({ previous, next: { ...previous, codeVersionId: version.id },
      catalog: withVersion, targets }), withVersion));
    mutation.clearError();
  }
  function save() {
    return mutation.run(() => {
      const input = buildTaskInput({ values, catalog: currentCatalog, targets, task });
      if (!task) return tasksApi.create(projectId, input);
      const { experimentId: _experimentId, ...changes } = input;
      return tasksApi.update(projectId, task.id, { ...changes, expectedRevision: task.revision });
    });
  }
  return { ...mutation, values, changeValues, selectSavedCodeVersion, catalog: currentCatalog, save };
}
