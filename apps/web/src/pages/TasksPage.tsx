import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Play, Plus, RefreshCw } from 'lucide-react';
import type { ExperimentTask, ExecutionMode } from '@mmt/contracts';
import { tasksApi } from '../api/tasks';
import { useProject } from '../hooks/useProject';
import { useProjectTargets } from '../hooks/useProjectTargets';
import { useExecutionCatalog } from '../hooks/useExecutionCatalog';
import { useQuery } from '../hooks/useQuery';
import { useTaskRunHistory } from '../hooks/useTaskRunHistory';
import { PageHeader } from '../components/PageHeader';
import { ListFilterBar, ListFilterSelect } from '../components/ListFilters';
import { Resource } from '../components/Feedback';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { RegistryLayout } from '../components/RegistryLayout';
import { TaskDetails } from '../components/TaskDetails';
import { TaskRunHistory } from '../components/TaskRunHistory';
import { TaskHistoryPagination } from '../components/TaskHistoryPagination';
import { TaskEditDialog } from '../dialogs/TaskEditDialog';
import { TaskLaunchDialog } from '../dialogs/TaskLaunchDialog';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

type TaskDialog = { kind: 'create' } | { kind: 'edit'; task: ExperimentTask } |
  { kind: 'launch'; task: ExperimentTask; mode: ExecutionMode };

export function TasksPage() {
  useLocale();
  const { project, canEdit } = useProject();
  const [params, setParams] = useSearchParams();
  const experimentId = params.get('experiment') ?? '';
  const [dialog, setDialog] = useState<TaskDialog | null>(null);
  const testCommandNoteId = useId();
  const catalog = useExecutionCatalog(project.id);
  const targets = useProjectTargets(project.id);
  const tasks = useQuery({ key: `${project.id}:tasks:${experimentId}`, load: (signal) => tasksApi.list(project.id, experimentId || undefined, signal) });
  const selected = tasks.value?.find((task) => task.id === params.get('id'));
  const history = useTaskRunHistory({ projectId: project.id, taskId: selected?.id });
  // Projectに1件もTaskが無いときは、絞り込む対象が無いので絞り込みを出さない。
  const hasNoTasks = !experimentId && tasks.value?.length === 0;
  function reload() { tasks.reload(); catalog.reload(); targets.reload(); history.reload(); }
  function closeTask() {
    setParams((previous) => { const next = new URLSearchParams(previous); next.delete('id'); next.delete('historyCursor'); return next; });
  }
  function selectTask(task: ExperimentTask) {
    setParams((previous) => { const next = new URLSearchParams(previous); next.set('id', task.id); next.delete('historyCursor'); return next; });
  }
  return <section className="page tasks-page" data-testid="tasks-page">
    <PageHeader title={text.tasks} eyebrow={project.name} actions={<>
      {canEdit && <button className="button primary" onClick={() => setDialog({ kind: 'create' })}><Plus size={15} />{text.newTask}</button>}
      <button className="icon-button" aria-label={text.refresh} onClick={reload}><RefreshCw size={17} /></button>
    </>} />
    <Resource query={catalog}>{(entries) => <Resource query={targets}>{(computeTargets) => {
      const hasTestCommand = (task: ExperimentTask) =>
        Boolean(entries.codeVersions.find((version) => version.id === task.codeVersionId)?.testEntrypoint?.length);
      const experimentName = (task: ExperimentTask) =>
        entries.experiments.find((item) => item.id === task.experimentId)?.name ?? task.experimentId;
      return <>
      {/* 絞り込みは一覧のもの。Taskの詳細を開いている間は出さない。 */}
      {!hasNoTasks && !selected && <ListFilterBar label={text.taskFilters}>
        <ListFilterSelect
          label={text.experiments}
          value={experimentId}
          options={[
            { value: '', label: text.allExperiments },
            ...entries.experiments.map((experiment) => ({ value: experiment.id, label: experiment.name })),
          ]}
          onChange={(value) => setParams(value ? { experiment: value } : {})}
        />
      </ListFilterBar>}
      <Resource query={tasks}>{(items) => <RegistryLayout isDetailOpen={Boolean(selected)} backLabel={textTemplates.backToList(text.tasks)} onBack={closeTask} list={<ResponsiveTable rows={items} rowKey={(task) => task.id}
        selectedKey={selected?.id} empty={canEdit ? text.noTasksCanCreate : text.noTasks} columns={[
          // 実験の名前は名前の下に小さく添える。列にすると一覧の幅の中で名前の列が細くなり、Taskの
          // 名前が2行に折れる。
          { key: 'name', priority: 'primary', header: text.name, render: (task) => <>
            <button className="link-button" onClick={() => selectTask(task)}>{task.name}</button>
            <small>{experimentName(task)}</small>
          </> },
          { key: 'kind', priority: 'primary', header: text.kind, render: (task) => text[task.kind] },
          { key: 'revision', priority: 'secondary', header: text.taskRevision, render: (task) => task.revision },
        ]} />}>
        {selected && <>
          <div className="section-heading"><h2>{selected.name}</h2>
            {canEdit && <div className="task-actions">
              <button className="button small" onClick={() => setDialog({ kind: 'edit', task: selected })}>{text.editTask}</button>
              <button className="button small primary" data-testid="task-launch-run"
                onClick={() => setDialog({ kind: 'launch', task: selected, mode: 'run' })}><Play size={13} />{text.launchRun}</button>
              <button className="button small" data-testid="task-launch-test"
                aria-describedby={hasTestCommand(selected) ? undefined : testCommandNoteId}
                disabled={!hasTestCommand(selected)}
                onClick={() => setDialog({ kind: 'launch', task: selected, mode: 'test' })}>{text.launchTest}</button>
            </div>}
          </div>
          {/* タッチスクリーンでは出ないツールチップだけでなく、ページの中にも書く。 */}
          {canEdit && !hasTestCommand(selected) && <p id={testCommandNoteId} className="muted">{text.testCommandRequired}</p>}
          <TaskDetails task={selected} catalog={entries} targets={computeTargets} />
          <h3>{text.taskHistory}</h3>
          <Resource query={history}>{(historyPage) => <>
            <TaskRunHistory runs={historyPage.items} projectId={project.id} />
            <TaskHistoryPagination cursor={history.cursor} nextCursor={historyPage.nextCursor} loading={history.loading} onChange={history.changeCursor} />
          </>}</Resource>
        </>}
      </RegistryLayout>}</Resource>
      {dialog && dialog.kind !== 'launch' && <TaskEditDialog task={dialog.kind === 'edit' ? dialog.task : undefined}
        experimentId={experimentId || entries.experiments[0]?.id} catalog={entries} targets={computeTargets}
        onClose={() => setDialog(null)} onSaved={(task) => { setDialog(null); reload(); selectTask(task); }} />}
      {dialog?.kind === 'launch' && <TaskLaunchDialog task={dialog.task} initialMode={dialog.mode} catalog={entries} targets={computeTargets}
        onClose={() => setDialog(null)} onSaved={() => { setDialog(null); history.reload(); catalog.reload(); }} />}
    </>;
    }}</Resource>}</Resource>
  </section>;
}
