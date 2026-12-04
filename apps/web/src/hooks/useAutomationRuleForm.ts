import { useState } from 'react';
import type { ModelAutomationRule } from '@mmt/contracts';
import { automationApi } from '../api/automation';
import type { AutomationCatalog } from '../types/modelAutomation';
import type { FormValues } from '../types/form';
import { buildAutomationRuleInput, updateAutomationValues } from '../lib/modelAutomationInput';
import { automationRuleFormFields } from '../lib/automationRuleFormFields';
import { settleSoleCandidates } from '../lib/requiredSelect';
import { useMutation } from './useMutation';

export function useAutomationRuleForm({
  projectId,
  catalog,
  initialValues,
}: {
  projectId: string;
  catalog: AutomationCatalog;
  initialValues: () => FormValues;
}) {
  // 必須の選択欄（Experiment、コードバージョン、コンピュータ）の候補が1つなら、それを選んでおく。
  const settle = (next: FormValues) =>
    settleSoleCandidates((filled) => automationRuleFormFields({ values: filled, catalog }), next);
  const [values, setValues] = useState(() => settle(initialValues()));
  const mutation = useMutation();
  function changeValues(next: FormValues) {
    setValues((previous) => settle(updateAutomationValues({ previous, next, catalog })));
    mutation.clearError();
  }
  function save(): Promise<ModelAutomationRule | undefined> {
    return mutation.run(() =>
      automationApi.createRule(projectId, buildAutomationRuleInput(values, catalog)),
    );
  }
  return { ...mutation, values, changeValues, save };
}
