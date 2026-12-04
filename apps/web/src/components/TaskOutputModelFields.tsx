import type { CodeVersion } from '@mmt/contracts';
import type { ExecutionCatalog } from '../types/executionCatalog';
import type { FormValues } from '../types/form';
import { taskOutputModelFormFields } from '../lib/taskFormFields';
import { FormFields } from './FormFields';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

export function TaskOutputModelFields({ values, catalog, code, onChange }: {
  values: FormValues; catalog: ExecutionCatalog; code: CodeVersion | undefined;
  onChange: (values: FormValues) => void;
}) {
  useLocale();
  return <fieldset className="task-output-model" data-testid="task-output-model">
    <legend>{text.outputModelSettings}</legend>
    <FormFields fields={taskOutputModelFormFields({ values, catalog, code })} values={values} onChange={onChange} />
  </fieldset>;
}
