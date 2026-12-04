import type { ComputeTarget } from '@mmt/contracts';
import type { FormValues } from '../types/form';
import type { buildCatalogOptions } from './catalogOptions';
import { getFieldValue, getSelectedValues } from './formValues';
import type { ClearedLaunchChoice } from './launchFormChanges';
import { launchResourceFields, launchSetupFields } from './launchFormFields';
import { launchChoices, type LaunchCandidates } from './launchFormValues';
import { settleSoleCandidates } from './requiredSelect';

/** 外したと伝える選択と、それを持つフォームの欄。GPUは選択欄ではないので、自動では選び直さない。 */
const CLEARED_CHOICE_FIELDS: Record<Exclude<ClearedLaunchChoice, 'gpus'>, string> = {
  codeVersion: 'codeVersionId',
  target: 'targetId',
};

/**
 * 起動のフォームの必須の選択欄（Experiment、コードバージョン、コンピュータ）のうち、候補が1つのものを
 * 選んでおく。両方の手順の欄を見るので、1つ目の手順でコードが決まれば、2つ目のコンピュータも決まる。
 */
export function settleLaunchValues<Target extends ComputeTarget>({
  values,
  candidates,
  options,
}: {
  values: FormValues;
  candidates: LaunchCandidates<Target>;
  options: ReturnType<typeof buildCatalogOptions>;
}): FormValues {
  return settleSoleCandidates((current) => {
    const choices = launchChoices(current, candidates);
    return [
      ...launchSetupFields({ options, choices }),
      // 候補の数だけを見るので、workerの有無の印（選択肢の名前）は要らない。
      ...launchResourceFields({ choices, coverageOf: () => undefined }),
    ];
  }, values);
}

/**
 * 編集で外した選択のうち、利用者にまだ伝える必要があるもの。外したあと候補が1つで選び直した
 * ものは伝えない（「選び直してください」と言いながら選んである状態にしない）。コンピュータを
 * 選び直したときは、前のコンピュータで選んでいたGPUが外れたことを代わりに伝える。
 */
export function clearedChoicesAfterSettle({
  cleared,
  previous,
  settled,
}: {
  cleared: readonly ClearedLaunchChoice[];
  previous: FormValues;
  settled: FormValues;
}): ClearedLaunchChoice[] {
  const isRefilled = (choice: ClearedLaunchChoice) =>
    choice !== 'gpus' && getFieldValue(settled, CLEARED_CHOICE_FIELDS[choice]) !== '';
  const remaining = cleared.filter((choice) => !isRefilled(choice));
  const lostGpus =
    cleared.includes('target') &&
    isRefilled('target') &&
    getSelectedValues(previous, 'gpuIds').length > 0;
  return lostGpus && !remaining.includes('gpus') ? [...remaining, 'gpus'] : remaining;
}
