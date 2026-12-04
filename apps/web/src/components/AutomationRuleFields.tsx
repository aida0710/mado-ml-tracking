import type { AutomationCatalog } from '../types/modelAutomation';
import type { FormValues } from '../types/form';
import { FormFields } from './FormFields';
import { CodeRuntimeDetails } from './CodeRuntimeDetails';
import { MissingCodeNotice } from './MissingCodeNotice';
import { AUTOMATION_KINDS } from '../lib/modelAutomationInput';
import { automationRuleChoices, automationRuleFormFields } from '../lib/automationRuleFormFields';
import { explainMissingCodeCandidates } from '../lib/codeCandidateReason';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

export function AutomationRuleFields({
  values,
  catalog,
  onChange,
}: {
  values: FormValues;
  catalog: AutomationCatalog;
  onChange: (values: FormValues) => void;
}) {
  useLocale();
  const context = { values, catalog };
  const { modelFamilies, kind, code, compatibleTargets } = automationRuleChoices(context);
  const fields = automationRuleFormFields(context);
  // コードバージョンの一覧に候補が無いときに一覧の下で伝える文。空の一覧を行き止まりにしない。
  const missingCode = AUTOMATION_KINDS.includes(kind)
    ? explainMissingCodeCandidates({
        codeVersions: catalog.registry.codeVersions,
        taskType: kind,
        families: modelFamilies,
      })
    : null;
  const codeEnd = fields.findIndex((field) => field.name === 'codeVersionId') + 1;
  return (
    <>
      <FormFields fields={fields.slice(0, codeEnd)} values={values} onChange={onChange} />
      {missingCode && <MissingCodeNotice reason={missingCode} />}
      <FormFields fields={fields.slice(codeEnd)} values={values} onChange={onChange} />
      {code && <CodeRuntimeDetails version={code} />}
      {code && !compatibleTargets.length && <p className="notice">{text.noCompatibleTargets}</p>}
    </>
  );
}
