import { useRef, useState, type ReactNode } from 'react';
import type { ComputeTarget, Experiment, ExperimentTask, Sweep, SweepMethod, SweepObjective } from '@mmt/contracts';
import { sweepsApi } from '../../api/sweeps';
import { isApiError, type ApiError } from '@mado/design-system/http';
import { useMutation } from '../../hooks/useMutation';
import { useTaskMetricNames } from '../../hooks/useSweeps';
import { useCodeVersionDetail } from '../../hooks/useCodeVersionDetail';
import { isTargetCompatible } from '../../lib/runtimeValidation';
import { toggleValue } from '../../lib/formValues';
import { suggestMetricNames } from '../../lib/metricNameSuggestions';
import { formatErrorMessage } from '../../lib/errorMessage';
import {
  MAX_GRID_COMBINATIONS,
  SweepConfigError,
  convertWandbSweepConfig,
  countGridCombinations,
  rowIdForSpaceError,
  rowsToSearchSpace,
  toWandbSweepConfig,
} from '../../lib/sweepConfig';
import {
  applySearchSettings,
  buildSweepCreate,
  formSearchSettings,
  initialSweepForm,
  type SweepFormField,
  type SweepFormValues,
} from '../../lib/sweepForm';
import { CheckboxList } from '../CheckboxList';
import { Dialog } from '../Dialog';
import { ErrorNotice } from '../Feedback';
import { LabeledField } from '../LabeledField';
import { RequiredMark } from '../RequiredMark';
import { SuggestionInput } from '../SuggestionInput';
import { SearchSpaceEditor } from './SearchSpaceEditor';
import { useLocale } from '../../i18n/useLocale';
import { sweepAggregationLabels, sweepGoalLabels, sweepMethodLabels } from '../../i18n/sweeps';
import { text, textTemplates } from '../../i18n/catalog';
import { formatList, formatNote } from '../../i18n/textJoining';

// API はこの 422 の横の項目 `parameter` に、該当する parameter を置く（domain/sweeps/searchSpace.ts）。
const SPACE_INVALID_CODE = 'sweep_space_invalid';
// フォームを開いたときの1行。後から足す行は`row-<n>`なので、idがぶつからない。
const INITIAL_SEARCH_SPACE_ROW_ID = 'row-initial';

/** 探索空間についての422。それが指す行に出すか、行の上に出す。 */
interface SpaceError {
  rowId: string | null;
  failure: ApiError;
}

export function CreateSweepDialog({
  projectId,
  tasks,
  experiments,
  targets,
  onClose,
  onCreated,
}: {
  projectId: string;
  tasks: ExperimentTask[];
  experiments: Experiment[];
  targets: ComputeTarget[];
  onClose: () => void;
  onCreated: (sweep: Sweep) => void;
}) {
  useLocale();
  // 後から足す行はカウンターで番号を振る。カウンターを進めるのはイベントハンドラだけ。
  const nextRowId = useRef(0);
  const createRowId = () => `row-${nextRowId.current++}`;
  const [form, setForm] = useState<SweepFormValues>(() =>
    initialSweepForm(tasks[0]?.id ?? '', () => INITIAL_SEARCH_SPACE_ROW_ID),
  );
  const [isSubmitted, setSubmitted] = useState(false);
  const [spaceError, setSpaceError] = useState<SpaceError | null>(null);
  const mutation = useMutation();
  const metricNames = useTaskMetricNames(projectId, form.taskId);
  const recordedMetricNames = metricNames.value ?? [];
  const task = tasks.find((item) => item.id === form.taskId);
  const experiment = experiments.find((item) => item.id === task?.experimentId);
  // Taskを実行するときと同じく、試行を引き受けるのはTaskのコードのランタイムを持つコンピュータだけ。
  const taskCode = useCodeVersionDetail(projectId, task?.codeVersionId);
  const usableTargets = targets.filter((target) =>
    taskCode.value ? isTargetCompatible(target, taskCode.value.version) : target.enabled,
  );
  const taskTarget = targets.find((target) => target.id === task?.targetId);
  // 試行は選んだコンピュータで動く。選ばなければTaskのコンピュータで動く。
  const trialTarget = targets.find((target) => target.id === form.targetId) ?? taskTarget;
  // GPUを選ばないとTaskのGPU IDを使うが、別のコンピュータにはそのGPUが無いかもしれない（APIが拒む）。
  const missingTaskGpus =
    form.targetId && trialTarget?.executor !== 'site' && !form.gpuIds.length && task
      ? task.gpuIds.filter((id) => !trialTarget?.gpuIds.includes(id))
      : [];
  const validation = buildSweepCreate(form);
  const fieldErrors = isSubmitted ? validation.fieldErrors : {};
  const rowErrors = {
    ...(isSubmitted ? validation.rowErrors : {}),
    ...(spaceError?.rowId ? { [spaceError.rowId]: formatErrorMessage(spaceError.failure) } : {}),
  };
  const gridCombinations = countGridCombinations(rowsToSearchSpace(form.rows, form.method).searchSpace);
  // gridはmaxTrialsにかかわらず、全組み合わせを実行した時点で止まる。作成前にそれを伝える。
  const isGridShorterThanMaxTrials =
    form.method === 'grid' &&
    gridCombinations !== null &&
    gridCombinations < (Number(form.maxTrials) || 0);

  function change(values: Partial<SweepFormValues>) {
    // コンピュータはTaskのランタイムに従い、GPU IDは1つのコンピュータのもの。
    const dependents: Partial<SweepFormValues> =
      'taskId' in values ? { targetId: '', gpuIds: [] } : 'targetId' in values ? { gpuIds: [] } : {};
    setForm((previous) => ({ ...previous, ...dependents, ...values }));
    // APIからの行ごとのメッセージは、送ったときの行についてのもの。
    if ('rows' in values || 'method' in values) setSpaceError(null);
  }

  function loadWandbConfig(config: unknown): SweepConfigError | null {
    try {
      const settings = convertWandbSweepConfig(config);
      change(applySearchSettings(form, settings, createRowId));
      return null;
    } catch (error) {
      if (error instanceof SweepConfigError) return error;
      throw error;
    }
  }

  async function submit() {
    setSubmitted(true);
    setSpaceError(null);
    const isGridTooLarge = form.method === 'grid' && gridCombinations !== null && gridCombinations > MAX_GRID_COMBINATIONS;
    if (!validation.input || isGridTooLarge) return;
    const input = validation.input;
    const created = await mutation.run(async () => {
      try {
        return await sweepsApi.create(projectId, input);
      } catch (error) {
        if (!isApiError(error) || error.code !== SPACE_INVALID_CODE) throw error;
        const rowId = rowIdForSpaceError(error.details.parameter, form.rows);
        setSpaceError({ rowId, failure: error });
        return undefined;
      }
    });
    if (created) onCreated(created);
  }

  return (
    <Dialog title={text.sweepNew} onClose={onClose} dismissible={!mutation.pending} size="wide">
      <form className="sweep-create-form" data-testid="sweep-create-form" onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}>
        <fieldset disabled={mutation.pending}>
          <div className="sweep-form-grid">
            <Field label={text.name} error={fieldErrors.name} required>
              <input value={form.name} onChange={(event) => change({ name: event.target.value })} />
            </Field>
            <Field label={text.sweepTask} error={fieldErrors.taskId} required>
              <select value={form.taskId} onChange={(event) => change({ taskId: event.target.value })}>
                {tasks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <Field label={text.sweepMethod}>
              <select value={form.method} onChange={(event) => change({ method: event.target.value as SweepMethod })}>
                {(Object.keys(sweepMethodLabels) as SweepMethod[]).map((method) => (
                  <option key={method} value={method}>{sweepMethodLabels[method]}</option>
                ))}
              </select>
            </Field>
          </div>
          {task && (
            <p className="muted sweep-task-pin">
              {text.sweepTaskRevision} {task.revision}: {text.sweepTaskRevisionPinned}
              <br />
              {text.sweepExperiment}: {experiment?.name ?? task.experimentId}{formatNote(text.sweepExperimentHint)}
            </p>
          )}
          <div className="sweep-form-grid">
            <Field label={text.sweepTarget} hint={text.sweepTargetRuntimeHint}>
              <select value={form.targetId} onChange={(event) => change({ targetId: event.target.value })}>
                <option value="">
                  {taskTarget ? textTemplates.sweepTargetTaskDefault(taskTarget.name) : text.sweepTaskDefault}
                </option>
                {usableTargets.map((target) => (
                  <option key={target.id} value={target.id}>{target.name}</option>
                ))}
              </select>
            </Field>
            {trialTarget?.executor === 'site' ? (
              <p className="muted">{text.sweepGpuSiteTaskDefault}</p>
            ) : (
              <CheckboxList
                legend={text.sweepGpuIds}
                options={(trialTarget?.gpuIds ?? []).map((id) => ({ value: id, label: id }))}
                selected={form.gpuIds}
                onToggle={(id) => change({ gpuIds: toggleValue(form.gpuIds, id) })}
                empty={text.gpuNoneOnTarget}
              />
            )}
            {missingTaskGpus.length > 0 && (
              <p className="notice error" role="status">
                {textTemplates.sweepTaskGpusMissing(formatList(missingTaskGpus))}
              </p>
            )}
          </div>
          <fieldset className="sweep-objective">
            <legend>{text.sweepObjective}</legend>
            <div className="sweep-form-grid">
              {/* 候補の一覧を持つ欄は<label>で包まない（一覧のクリックがラベルの操作にもなる）。 */}
              <LabeledField label={text.sweepObjectiveMetric} required invalid={Boolean(fieldErrors.metric)}>
                {(id) => (
                  <>
                    <SuggestionInput
                      id={id}
                      value={form.metric}
                      onChange={(metric) => change({ metric })}
                      suggest={async (value) => suggestMetricNames(value, recordedMetricNames)}
                      offerWhenEmpty
                      refreshKey={recordedMetricNames.join('\n')}
                      placeholder={recordedMetricNames.length ? text.sweepObjectiveMetricPlaceholder : undefined}
                    />
                    {fieldErrors.metric && <span className="sweep-field-error" role="alert">{fieldErrors.metric}</span>}
                  </>
                )}
              </LabeledField>
              <Field label={text.sweepGoal}>
                <select value={form.goal} onChange={(event) => change({ goal: event.target.value as SweepObjective['goal'] })}>
                  {(Object.keys(sweepGoalLabels) as SweepObjective['goal'][]).map((goal) => (
                    <option key={goal} value={goal}>{sweepGoalLabels[goal]}</option>
                  ))}
                </select>
              </Field>
              <Field label={text.sweepAggregation}>
                <select value={form.aggregation}
                  onChange={(event) => change({ aggregation: event.target.value as SweepObjective['aggregation'] })}>
                  {(Object.keys(sweepAggregationLabels) as SweepObjective['aggregation'][]).map((aggregation) => (
                    <option key={aggregation} value={aggregation}>{sweepAggregationLabels[aggregation]}</option>
                  ))}
                </select>
              </Field>
            </div>
            <p className="muted">{text.sweepObjectiveMetricHint}</p>
          </fieldset>
          {isGridShorterThanMaxTrials && gridCombinations !== null && (
            <p className="notice" role="status">{textTemplates.sweepGridFewerThanMaxTrials(gridCombinations)}</p>
          )}
          <div className="sweep-form-grid">
            <IntegerField label={text.sweepMaxTrials} field="maxTrials" form={form} errors={fieldErrors} onChange={change} required />
            <IntegerField label={text.sweepParallelism} field="parallelism" form={form} errors={fieldErrors} onChange={change} required />
            <IntegerField label={text.sweepSeed} field="seed" form={form} errors={fieldErrors} onChange={change} />
          </div>
          <fieldset className="sweep-early-stopping">
            <legend>{text.sweepEarlyStopping}</legend>
            <div className="sweep-form-grid">
              <Field label={text.sweepEarlyStopping}>
                <select value={form.earlyStopping}
                  onChange={(event) => change({ earlyStopping: event.target.value as SweepFormValues['earlyStopping'] })}>
                  <option value="none">{text.sweepEarlyStoppingNone}</option>
                  <option value="hyperband">{text.sweepEarlyStoppingHyperband}</option>
                </select>
              </Field>
              {form.earlyStopping === 'hyperband' && (
                <>
                  <IntegerField label={text.sweepMinIter} field="minIter" form={form} errors={fieldErrors} onChange={change} />
                  <IntegerField label={text.sweepEta} field="eta" form={form} errors={fieldErrors} onChange={change} />
                  <IntegerField label={text.sweepMaxIter} field="maxIter" form={form} errors={fieldErrors} onChange={change} />
                </>
              )}
            </div>
          </fieldset>
          {spaceError && !spaceError.rowId && <p className="sweep-field-error" role="alert">{formatErrorMessage(spaceError.failure)}</p>}
          {isSubmitted && validation.searchSpaceError && (
            <p className="sweep-field-error" role="alert">{validation.searchSpaceError}</p>
          )}
          <SearchSpaceEditor
            rows={form.rows}
            method={form.method}
            rowErrors={rowErrors}
            gridCombinations={form.method === 'grid' ? gridCombinations : null}
            createRowId={createRowId}
            onRowsChange={(rows) => change({ rows })}
            currentWandbConfig={() => {
              const settings = formSearchSettings(form);
              return settings ? toWandbSweepConfig(settings) : null;
            }}
            onLoadWandbConfig={loadWandbConfig}
          />
        </fieldset>
        <ErrorNotice message={mutation.error} />
        <footer>
          <button type="button" className="button" onClick={onClose} disabled={mutation.pending}>{text.cancel}</button>
          <button className="button primary" disabled={mutation.pending || !tasks.length}>
            {mutation.pending ? text.loading : text.create}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

function Field({
  label,
  error,
  hint,
  required = false,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  /** 空では作れない欄。ラベルに必須の印を付ける（値の検査はbuildSweepCreate）。 */
  required?: boolean;
  children: ReactNode;
}) {
  useLocale();
  return (
    <label className={`field${error ? ' invalid' : ''}`}>
      <span>
        {label}
        {required && <RequiredMark />}
      </span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
      {error && <span className="sweep-field-error" role="alert">{error}</span>}
    </label>
  );
}

function IntegerField({
  label,
  field,
  form,
  errors,
  onChange,
  required = false,
}: {
  label: string;
  field: Extract<SweepFormField, keyof SweepFormValues>;
  form: SweepFormValues;
  errors: Partial<Record<SweepFormField, string>>;
  onChange: (values: Partial<SweepFormValues>) => void;
  required?: boolean;
}) {
  useLocale();
  return (
    <Field label={label} error={errors[field]} required={required}>
      <input value={form[field]} className="mono" inputMode="numeric"
        onChange={(event) => onChange({ [field]: event.target.value })} />
    </Field>
  );
}
