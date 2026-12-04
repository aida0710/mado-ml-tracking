import type { ExperimentTask } from '@mmt/contracts';
import { tasksApi } from '../api/tasks';
import { registryApi } from '../api/registry';
import { useQuery, type QueryState } from './useQuery';
import { useQualifiedDatasetVersionLabel } from './useQualifiedDatasetVersionLabel';

export interface WorkflowOptions {
  tasks: ExperimentTask[];
  datasetVersions: { value: string; label: string }[];
}

/**
 * ワークフローのステップで選べるTaskとデータセットのバージョン。バージョンの名前は表示言語に従う
 * （Run「〈名前〉」）ので、読み込んだ状態には保存したままの名前を持ち、描くたびに名前を付ける。
 */
export function useWorkflowOptions(projectId: string): QueryState<WorkflowOptions> {
  const loaded = useQuery({ key: `workflow-options:${projectId}`, load: async (signal) => {
    const [tasks, datasets] = await Promise.all([
      tasksApi.list(projectId, undefined, signal),
      registryApi.datasets(projectId, signal),
    ]);
    const datasetVersions = (
      await Promise.all(datasets.map((dataset) => registryApi.datasetVersions(projectId, dataset.id, signal)))
    ).flat();
    return { tasks: tasks.filter((task) => task.targetId !== null), datasetVersions };
  } });
  const datasetVersionLabel = useQualifiedDatasetVersionLabel(projectId, loaded.value?.datasetVersions);
  return {
    ...loaded,
    value: loaded.value && {
      tasks: loaded.value.tasks,
      datasetVersions: loaded.value.datasetVersions.map((version) => ({
        value: version.id,
        label: datasetVersionLabel(version),
      })),
    },
  };
}
