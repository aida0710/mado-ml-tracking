import type { FormValues } from '../types/form';
import type { HookCatalog } from '../types/hooks';
import { FormFields } from './FormFields';
import { CodeRuntimeDetails } from './CodeRuntimeDetails';
import { hookFormChoices, hookFormSections } from '../lib/hookFormFields';
import { usesRegisteredModelVersion } from '../lib/hookInput';
import { isManualSite } from '../lib/manualSubmission';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * フックの作成フォーム。きっかけとその絞り込み、起動ごとに作るJob（実行先がsiteならsiteの資源も）、
 * 起動の頻度の制限。
 */
export function HookFields({
  values,
  catalog,
  onChange,
}: {
  values: FormValues;
  catalog: HookCatalog;
  onChange: (values: FormValues) => void;
}) {
  useLocale();
  const context = { values, catalog };
  const { trigger, filterFields, code, compatibleTargets, target } = hookFormChoices(context);
  const { triggerFields, filterFormFields, templateFields, limitFields } =
    hookFormSections(context);
  return (
    <>
      <FormFields fields={triggerFields} values={values} onChange={onChange} />
      {filterFields.length > 0 && (
        <>
          <h3 className="form-section-heading">{text.hookFilter}</h3>
          <p className="muted">{text.hookFilterHint}</p>
          <FormFields fields={filterFormFields} values={values} onChange={onChange} />
        </>
      )}
      <h3 className="form-section-heading">{text.hookTemplate}</h3>
      {usesRegisteredModelVersion(trigger) && <p className="muted">{text.hookRegisteredModelVersion}</p>}
      <FormFields fields={templateFields} values={values} onChange={onChange} />
      {isManualSite(target) && (
        <p className="notice">{text.hookManualSiteNotice}</p>
      )}
      {code && <CodeRuntimeDetails version={code} />}
      {code && !compatibleTargets.length && <p className="notice">{text.noCompatibleTargets}</p>}
      <h3 className="form-section-heading">{text.hookLimits}</h3>
      <FormFields fields={limitFields} values={values} onChange={onChange} />
      <p className="muted">{text.hookFixedSettings}</p>
    </>
  );
}
