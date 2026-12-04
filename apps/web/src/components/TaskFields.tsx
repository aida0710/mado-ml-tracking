import type { ComputeTarget } from '@mmt/contracts';
import type { ExecutionCatalog } from '../types/executionCatalog';
import type { FormValues } from '../types/form';
import { explainMissingCodeCandidates } from '../lib/codeCandidateReason';
import { taskFormChoices, taskFormFields } from '../lib/taskFormFields';
import { hasOutputModel } from '../lib/taskInput';
import { FormFields } from './FormFields';
import { MissingCodeNotice } from './MissingCodeNotice';
import { TaskOutputModelFields } from './TaskOutputModelFields';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

export function TaskFields({ values, catalog, targets, onChange, isEditing = false, launchOnly = false }: {
  values: FormValues; catalog: ExecutionCatalog; targets: ComputeTarget[];
  onChange: (values: FormValues) => void; isEditing?: boolean; launchOnly?: boolean;
}) {
  useLocale();
  const context = { values, catalog, targets, isEditing, launchOnly };
  const { kind, model, code, target, compatibleCodes, isSite, hasGpus } = taskFormChoices(context);
  const fields = taskFormFields(context);
  // コードバージョンの一覧に候補が無いときに一覧の下で伝える文。空の一覧を行き止まりにしない。
  const missingCode = !launchOnly && !compatibleCodes.length
    ? explainMissingCodeCandidates({ codeVersions: catalog.codeVersions, taskType: kind || undefined, families: model ? [model.family] : [] })
    : null;
  const codeIndex = fields.findIndex((field) => field.name === 'codeVersionId') + 1;
  const gpuIndex = fields.findIndex((field) => field.name === 'gpuIds');
  return <>
    <FormFields fields={fields.slice(0, codeIndex)} values={values} onChange={onChange} />
    {missingCode && <MissingCodeNotice reason={missingCode} />}
    <FormFields fields={fields.slice(codeIndex, gpuIndex)} values={values} onChange={onChange} />
    {/* GPUの無いコンピュータには、空の一覧の代わりに注記を出す（欄のまとまりの間に描く）。 */}
    {!hasGpus && !isSite && <div className="field">
      <span>{text.gpuIds}</span>
      <p className="muted field-note">{target ? text.gpuNoneOnTarget : text.gpuSelectTargetFirst}</p>
    </div>}
    <FormFields fields={fields.slice(gpuIndex)} values={values} onChange={onChange} />
    {!launchOnly && hasOutputModel(kind) &&
      <TaskOutputModelFields values={values} catalog={catalog} code={code} onChange={onChange} />}
  </>;
}
