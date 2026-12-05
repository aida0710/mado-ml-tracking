import type { ComputeTarget, ExperimentTask, ExecutionMode, TaskExecution } from '@mmt/contracts';
import type { ExecutionCatalog } from '../types/executionCatalog';
import { useProject } from '../hooks/useProject';
import { useTaskLaunchForm } from '../hooks/useTaskLaunchForm';
import { getExecutionCommand, hasOutputModel, outputModelLabel } from '../lib/taskInput';
import { formatCommandLine } from '../lib/commandLine';
import { Dialog } from '../components/Dialog';
import { TaskFields } from '../components/TaskFields';
import { DetailsList, KeyValues } from '../components/JsonDetails';
import { ErrorNotice } from '../components/Feedback';
import { useLocale } from '../i18n/useLocale';
import { workbenchTextTemplates } from '../i18n/workbench';
import { text } from '../i18n/catalog';
import { codeSourceText } from '../i18n/codeSource';

export function TaskLaunchDialog({ task, initialMode, catalog, targets, onClose, onSaved }: {
  task: ExperimentTask; initialMode: ExecutionMode; catalog: ExecutionCatalog; targets: ComputeTarget[];
  onClose: () => void; onSaved: (execution: TaskExecution) => void;
}) {
  useLocale();
  const { project } = useProject();
  const form = useTaskLaunchForm({ projectId: project.id, task, initialMode, catalog, targets });
  const { mode } = form;
  const code = catalog.codeVersions.find((version) => version.id === task.codeVersionId);
  const command = code ? getExecutionCommand(code, mode) : [];
  return <Dialog title={`${task.name} · ${text.taskLaunch}`} onClose={onClose} dismissible={!form.pending} size="wide">
    <form onSubmit={(event) => {
      event.preventDefault();
      void form.launch().then((execution) => { if (execution) onSaved(execution); });
    }} data-testid="task-launch-form">
      <DetailsList entries={[[text.taskRevision, task.revision], [text.codeVersion, code?.version],
        [mode === 'test' ? codeSourceText.testCommandLine : codeSourceText.commandLine, command.length ? <code className="break-word">{formatCommandLine(command)}</code> : null]]} />
      {hasOutputModel(task.kind) && mode === 'run' && <p className="notice" data-testid="task-launch-registration">
        {task.outputModel ? workbenchTextTemplates.taskLaunchRegistration(outputModelLabel(task.outputModel, catalog)) : text.taskLaunchNoRegistration}
      </p>}
      <fieldset disabled={form.pending}>
        <details className="form-details"><summary>{text.parameters}</summary><KeyValues values={task.parameters} /></details>
        <label className="field"><span>{text.executionMode}</span>
          <select aria-label={text.executionMode} value={mode} onChange={(event) => form.changeMode(event.target.value as ExecutionMode)}>
            <option value="run">{text.runMode}</option><option value="test" disabled={!code?.testEntrypoint?.length}>{text.testMode}</option>
          </select>
        </label>
        {mode === 'test' && !code?.testEntrypoint?.length && <p className="notice">{text.testCommandRequired}</p>}
        <TaskFields values={form.values} catalog={catalog} targets={targets} launchOnly onChange={form.changeValues} />
      </fieldset>
      <p className="muted" data-testid="task-launch-progress-hint">{text.taskLaunchProgressHint}</p>
      <ErrorNotice message={form.error} />
      <footer>
        <button type="button" className="button" disabled={form.pending} onClick={onClose}>{text.cancel}</button>
        <button className="button primary" disabled={form.pending || (mode === 'test' && !code?.testEntrypoint?.length)}>
          {form.pending ? text.loading : mode === 'test' ? text.launchTest : text.launchRun}
        </button>
      </footer>
    </form>
  </Dialog>;
}
