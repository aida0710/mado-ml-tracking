import { useState } from 'react';
import type { HookCreated } from '@mmt/contracts';
import { hooksApi } from '../api/hooks';
import type { FormValues } from '../types/form';
import type { HookCatalog } from '../types/hooks';
import { buildHookInput, createHookValues, updateHookValues } from '../lib/hookInput';
import { allHookFormFields } from '../lib/hookFormFields';
import { settleSoleCandidates } from '../lib/requiredSelect';
import { useMutation } from './useMutation';

export function useHookForm({
  projectId,
  catalog,
  initialValues,
}: {
  projectId: string;
  catalog: HookCatalog;
  /** コピーしたフックの設定。新しいフックは既定値から始める。 */
  initialValues?: FormValues;
}) {
  // 必須の選択欄（Experiment、コードバージョン、コンピュータ）の候補が1つなら、それを選んでおく。
  const settle = (next: FormValues) =>
    settleSoleCandidates((filled) => allHookFormFields({ values: filled, catalog }), next);
  const [values, setValues] = useState(() => settle(initialValues ?? createHookValues()));
  const mutation = useMutation();
  function changeValues(next: FormValues) {
    setValues((previous) => settle(updateHookValues({ previous, next, catalog })));
    mutation.clearError();
  }
  function save(): Promise<HookCreated | undefined> {
    return mutation.run(() => hooksApi.create(projectId, buildHookInput(values, catalog)));
  }
  return { ...mutation, values, changeValues, save };
}
