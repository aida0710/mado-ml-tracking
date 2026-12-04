import { MAX_JOB_ATTEMPTS } from '@mmt/contracts';
import type { AutomationCatalog, AutomationKind } from '../types/modelAutomation';
import type { FormField, FormValues } from '../types/form';
import { buildCatalogOptions } from './catalogOptions';
import { targetChoiceLabel } from './computeTargetDisplay';
import { getFieldValue, getSelectedValues } from './formValues';
import {
  AUTOMATION_KINDS,
  AUTOMATION_TRIGGERS,
  isAutomationCodeCompatible,
  upstreamRuleCandidates,
} from './modelAutomationInput';
import { withSelectPrompt } from './requiredSelect';
import { isTargetCompatible } from './runtimeValidation';
import { text } from '../i18n/catalog';
import { automationText, automationTriggerLabels } from '../i18n/automation';

/** 自動実行ルールのフォームの値と、それを作る元のProjectのカタログ。 */
export interface AutomationRuleFormContext {
  values: FormValues;
  catalog: AutomationCatalog;
}

/** フォームの値が選んでいるものと、その選択で選べるコードバージョン・コンピュータ。 */
export function automationRuleChoices({ values, catalog }: AutomationRuleFormContext) {
  const modelFamilies = getSelectedValues(values, 'modelFamilies');
  const kind = getFieldValue(values, 'kind') as AutomationKind;
  const compatibleCodes = catalog.registry.codeVersions.filter((code) =>
    isAutomationCodeCompatible({ code, kind, modelFamilies }),
  );
  const code = compatibleCodes.find(
    (version) => version.id === getFieldValue(values, 'codeVersionId'),
  );
  const compatibleTargets = catalog.targets.filter(
    (target) => code && isTargetCompatible(target, code),
  );
  const target = compatibleTargets.find((item) => item.id === getFieldValue(values, 'targetId'));
  return { modelFamilies, kind, compatibleCodes, code, compatibleTargets, target };
}

/** 自動実行ルールのフォームの欄。きっかけ、対象のモデル系列、起動するRunとJobの設定。 */
export function automationRuleFormFields(context: AutomationRuleFormContext): FormField[] {
  const choices = context.catalog.registry;
  const options = buildCatalogOptions(choices);
  const { modelFamilies, compatibleCodes, compatibleTargets, target } =
    automationRuleChoices(context);
  // 選択済みのモデル系列は一覧に残す（コピーしたルールの系列は、もうどのモデルも
  // 使っていないことがある）。
  const families = [
    ...new Set([
      ...choices.models.map((model) => model.family),
      ...choices.codeVersions.flatMap((version) => version.supportedModelFamilies),
      ...modelFamilies,
    ]),
  ].sort();
  return [
    { name: 'name', label: text.name, required: true },
    {
      name: 'trigger',
      label: automationText.trigger,
      type: 'select',
      required: true,
      options: AUTOMATION_TRIGGERS.map((item) => ({
        value: item,
        label: automationTriggerLabels[item],
      })),
    },
    {
      name: 'upstreamRuleId',
      label: automationText.upstreamRule,
      type: 'select',
      required: true,
      visible: (current) => getFieldValue(current, 'trigger') === 'upstream_run_finished',
      options: withSelectPrompt(
        upstreamRuleCandidates(context.catalog.rules).map((rule) => ({
          value: rule.id,
          label: `${rule.name} · ${text[rule.kind]}`,
        })),
      ),
    },
    {
      name: 'modelFamilies',
      label: text.automationModelFamilies,
      type: 'checkboxes',
      required: true,
      options: families.map((family) => ({ value: family, label: family })),
    },
    {
      name: 'kind',
      label: text.kind,
      type: 'select',
      required: true,
      options: AUTOMATION_KINDS.map((item) => ({ value: item, label: text[item] })),
    },
    {
      name: 'experimentId',
      label: text.experiments,
      type: 'select',
      required: true,
      options: withSelectPrompt(options.experiments),
    },
    {
      name: 'codeVersionId',
      label: text.codeVersion,
      type: 'select',
      required: true,
      options: withSelectPrompt(
        options.codes.filter((option) =>
          compatibleCodes.some((version) => version.id === option.value),
        ),
      ),
    },
    {
      name: 'targetId',
      label: text.target,
      type: 'select',
      required: true,
      options: withSelectPrompt(
        compatibleTargets.map((item) => ({ value: item.id, label: targetChoiceLabel(item) })),
      ),
    },
    {
      name: 'gpuIds',
      label: text.gpuIds,
      type: 'checkboxes',
      options: (target?.gpuIds ?? []).map((id) => ({ value: id, label: id })),
      emptyText: target ? text.gpuNoneOnTarget : text.gpuSelectTargetFirst,
    },
    {
      name: 'inputDatasetVersionIds',
      label: text.inputDatasets,
      type: 'checkboxes',
      options: options.datasets,
    },
    { name: 'parameters', label: text.parametersJson, type: 'textarea' },
    { name: 'tags', label: text.tagsJson, type: 'textarea' },
    {
      name: 'maxAttempts',
      label: automationText.maxAttempts,
      type: 'number',
      required: true,
      min: 1,
      max: MAX_JOB_ATTEMPTS,
    },
    { name: 'enabled', label: text.enabled, type: 'checkbox' },
  ];
}
