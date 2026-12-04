import { MAX_JOB_GPU_COUNT, type CodeVersion, type ComputeTarget, type RunKind } from '@mmt/contracts';
import type { ExecutionCatalog } from '../types/executionCatalog';
import type { FormField, FormValues } from '../types/form';
import { getFieldValue } from './formValues';
import { buildCatalogOptions, withEmptyOption } from './catalogOptions';
import { isCodeCompatible, RUN_KINDS } from './executionValidation';
import { withSelectPrompt } from './requiredSelect';
import { isTargetCompatible } from './runtimeValidation';
import { isSiteTarget } from './siteExecutionInput';
import {
  getDefaultCodeCandidates,
  getOutputModelCandidates,
  getOutputModelFamilies,
  getOutputModelFamily,
  hasOutputModel,
} from './taskInput';
import { text } from '../i18n/catalog';

/** Taskのフォームの値と、それを作る元のProjectのカタログ・コンピュータ。 */
export interface TaskFormContext {
  values: FormValues;
  catalog: ExecutionCatalog;
  targets: readonly ComputeTarget[];
  /** 既存のTaskの編集。Experimentは作ったあと変えないので欄を出さない。 */
  isEditing?: boolean;
  /** Taskからの起動。Run名・モデル・入力・コンピュータとパラメータの上書きだけを出す。 */
  launchOnly?: boolean;
}

/** フォームの値が選んでいるものと、その選択で選べるコードバージョン。 */
export function taskFormChoices({ values, catalog, targets }: TaskFormContext) {
  const kind = getFieldValue(values, 'kind') as RunKind;
  const model = catalog.modelVersions.find((item) => item.id === values.modelVersionId);
  const code = catalog.codeVersions.find((item) => item.id === values.codeVersionId);
  const target = targets.find((item) => item.id === values.targetId);
  // siteはGPUの数と時間の上限を受け取り、ssh/localのコンピュータはGPUのIDを選択肢に出す。
  const isSite = isSiteTarget(target);
  return {
    kind,
    model,
    code,
    target,
    compatibleCodes: catalog.codeVersions.filter((item) => isCodeCompatible(item, kind, model)),
    isSite,
    hasGpus: !isSite && (target?.gpuIds.length ?? 0) > 0,
  };
}

/** Taskの本体の欄。出力モデルの欄は`taskOutputModelFormFields`。 */
export function taskFormFields(context: TaskFormContext): FormField[] {
  const { catalog, targets, isEditing = false, launchOnly = false } = context;
  const options = buildCatalogOptions(catalog);
  const { code, target, compatibleCodes, isSite, hasGpus } = taskFormChoices(context);
  // Taskにはコンピュータを決めずに置けるが、起動するときは決める。
  const targetOptions = targets
    .filter((item) => code && isTargetCompatible(item, code))
    .map((item) => ({ value: item.id, label: item.name }));
  return [
    { name: 'name', label: launchOnly ? text.runName : text.name, required: true },
    { name: 'description', label: text.description, type: 'textarea', visible: () => !launchOnly },
    {
      name: 'experimentId',
      label: text.experiments,
      type: 'select',
      required: true,
      options: withSelectPrompt(options.experiments),
      visible: () => !isEditing && !launchOnly,
    },
    {
      name: 'kind',
      label: text.kind,
      type: 'select',
      required: true,
      options: RUN_KINDS.map((value) => ({ value, label: text[value] })),
      visible: () => !launchOnly,
    },
    {
      name: 'modelVersionId',
      label: text.modelVersion,
      type: 'select',
      options: withEmptyOption(options.models),
    },
    {
      name: 'codeVersionId',
      label: text.codeVersion,
      type: 'select',
      required: true,
      options: withSelectPrompt(
        options.codes.filter((option) => compatibleCodes.some((item) => item.id === option.value)),
      ),
      visible: () => !launchOnly,
    },
    {
      name: 'inputDatasetVersionIds',
      label: text.inputDatasets,
      type: 'checkboxes',
      options: options.datasets,
    },
    {
      name: 'targetId',
      label: text.target,
      type: 'select',
      required: launchOnly,
      options: launchOnly ? withSelectPrompt(targetOptions) : withEmptyOption(targetOptions),
    },
    {
      name: 'gpuIds',
      label: text.gpuIds,
      type: 'checkboxes',
      options: target?.gpuIds.map((id) => ({ value: id, label: id })) ?? [],
      visible: () => hasGpus,
    },
    {
      name: 'gpuCount',
      label: text.gpuCount,
      type: 'number',
      min: 0,
      max: MAX_JOB_GPU_COUNT,
      visible: () => isSite,
    },
    {
      name: 'walltime',
      label: text.walltime,
      placeholder: text.walltimePlaceholder,
      visible: () => isSite,
    },
    {
      name: 'parameters',
      label: launchOnly ? text.taskParameterOverrides : text.parametersJson,
      type: 'textarea',
    },
    { name: 'tags', label: text.tagsJson, type: 'textarea', visible: () => !launchOnly },
  ];
}

const isOutputModelEnabled = (values: FormValues) =>
  getFieldValue(values, 'outputModelEnabled') === 'true';
const isCreatingOutputModel = (values: FormValues) =>
  getFieldValue(values, 'outputModelTarget') === 'create';

/** 学習・ファインチューニングのTaskが、成功したRunの出力を登録するモデルの欄。 */
export function taskOutputModelFormFields({
  values,
  catalog,
  code,
}: {
  values: FormValues;
  catalog: ExecutionCatalog;
  code: CodeVersion | undefined;
}): FormField[] {
  const models = getOutputModelCandidates(catalog.models, code);
  const family = getOutputModelFamily(values, catalog.models);
  const codeOptions = buildCatalogOptions({
    ...catalog,
    codeVersions: getDefaultCodeCandidates(catalog.codeVersions, family),
  }).codes;
  return [
    { name: 'outputModelEnabled', label: text.outputModelEnabled, type: 'checkbox' },
    {
      name: 'outputModelTarget',
      label: text.outputModelTarget,
      type: 'select',
      visible: isOutputModelEnabled,
      options: [
        { value: 'existing', label: text.outputModelExisting },
        { value: 'create', label: text.outputModelCreate },
      ],
    },
    {
      name: 'outputModelId',
      label: text.outputModelModel,
      type: 'select',
      required: true,
      options: withSelectPrompt(
        models.map((model) => ({ value: model.id, label: `${model.name} · ${model.family}` })),
      ),
      visible: (current) => isOutputModelEnabled(current) && !isCreatingOutputModel(current),
    },
    {
      name: 'outputModelName',
      label: text.outputModelName,
      required: true,
      visible: (current) => isOutputModelEnabled(current) && isCreatingOutputModel(current),
    },
    {
      name: 'outputModelFamily',
      label: text.family,
      type: 'select',
      required: true,
      options: withSelectPrompt(
        getOutputModelFamilies(code).map((value) => ({ value, label: value })),
      ),
      visible: (current) => isOutputModelEnabled(current) && isCreatingOutputModel(current),
    },
    {
      name: 'outputModelArtifactPath',
      label: text.outputModelArtifactPath,
      required: true,
      visible: isOutputModelEnabled,
    },
    {
      name: 'outputModelDefaultCodeVersionId',
      label: text.outputModelDefaultCode,
      type: 'select',
      options: withEmptyOption(codeOptions),
      visible: isOutputModelEnabled,
    },
  ];
}

/**
 * フォームに出るすべての欄（出力モデルの欄を含む）。必須の選択欄の候補が1つのときに、
 * フォームの状態の側でその候補を選んでおくために使う。
 */
export function allTaskFormFields(context: TaskFormContext): FormField[] {
  const { kind, code } = taskFormChoices(context);
  const showsOutputModel = !context.launchOnly && hasOutputModel(kind);
  return [
    ...taskFormFields(context),
    ...(showsOutputModel
      ? taskOutputModelFormFields({ values: context.values, catalog: context.catalog, code })
      : []),
  ];
}
