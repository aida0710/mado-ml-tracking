import type { WorkflowDatasetSource, WorkflowStep, WorkflowVersion } from '@mmt/contracts';
import { Link } from 'react-router-dom';
import { DetailsList, JsonDetails } from '../JsonDetails';
import { CodeVersionNameLink } from '../CodeVersionNameLink';
import { DatasetVersionNameLinks } from '../DatasetVersionNameLinks';
import { ModelVersionNameLink } from '../ModelVersionNameLink';
import { text } from '../../i18n/catalog';
import { workflowsText as labels, workflowsTextTemplates } from '../../i18n/workflows';
import { joinLabels } from '../../i18n/textJoining';
import { datasetUsageLabel } from '../../lib/workflowLabels';
import { QUALITY_GATE_OPERATOR_SYMBOLS } from '../../lib/workflowDraft';
import { useLocale } from '../../i18n/useLocale';

/** ステップのキーから、画面に出すステップ名。見つからなければキーのまま。 */
const stepNameOf = (steps: readonly WorkflowStep[], key: string): string =>
  steps.find((candidate) => candidate.key === key)?.name ?? key;

/** ステップの入力モデル。前のステップの出力ならそのステップ名、Taskのモデルならその名前。 */
function StepModelSource({
  step,
  steps,
  projectId,
}: {
  step: WorkflowStep;
  steps: readonly WorkflowStep[];
  projectId: string;
}) {
  useLocale();
  if (step.modelFromStepKey)
    return <>{workflowsTextTemplates.workflowModelFromStep(stepNameOf(steps, step.modelFromStepKey))}</>;
  if (!step.task.modelVersionId) return null;
  return <ModelVersionNameLink projectId={projectId} versionId={step.task.modelVersionId} />;
}

/** 入力データ。固定したデータセットバージョンならその名前、前のステップの出力ならステップ名。 */
function InputSource({
  source,
  steps,
  projectId,
}: {
  source: WorkflowDatasetSource;
  steps: readonly WorkflowStep[];
  projectId: string;
}) {
  useLocale();
  if (source.kind === 'dataset')
    return <DatasetVersionNameLinks projectId={projectId} versionIds={[source.datasetVersionId]} />;
  return (
    <span>
      {workflowsTextTemplates.workflowStepOutput(stepNameOf(steps, source.stepKey), source.datasetName)}
    </span>
  );
}

/** 選んだバージョンのステップ。Task・コード・モデル・入力は名前で出し、idはリンクのtitleに残す。 */
export function WorkflowVersionDetails({ version }: { version: WorkflowVersion }) {
  useLocale();
  const { projectId } = version;
  return (
    <ol className="workflow-steps">
      {version.steps.map((step) => (
        <li key={step.key} className="workflow-step">
          <h3>{joinLabels([step.name, text[step.task.kind]])}</h3>
          <DetailsList
            entries={[
              [
                labels.workflowTask,
                <Link to={`/projects/${projectId}/tasks?id=${step.task.id}`}>
                  {joinLabels([
                    step.task.name,
                    workflowsTextTemplates.workflowVersionLabel(step.task.revision),
                  ])}
                </Link>,
              ],
              [
                text.codeVersion,
                <CodeVersionNameLink projectId={projectId} codeVersionId={step.task.codeVersionId} />,
              ],
              [
                labels.workflowModelSource,
                // どちらも無ければ、DetailsListが「—」を出す。
                (step.modelFromStepKey || step.task.modelVersionId) && (
                  <StepModelSource step={step} steps={version.steps} projectId={projectId} />
                ),
              ],
            ]}
          />
          {step.inputs.length > 0 && (
            <>
              <h4>{labels.workflowInputs}</h4>
              <ul className="workflow-usage">
                {step.inputs.map((input, index) => (
                  <li key={index}>
                    <InputSource source={input.source} steps={version.steps} projectId={projectId} />
                    <span>{datasetUsageLabel(input)}</span>
                    {Object.keys(input.selection).length > 0 && (
                      <JsonDetails value={input.selection} />
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {step.qualityGates.length > 0 && (
            <>
              <h4>{labels.workflowQualityGates}</h4>
              <ul>
                {step.qualityGates.map((gate, index) => (
                  <li key={index} className="mono">
                    {gate.metric} {QUALITY_GATE_OPERATOR_SYMBOLS[gate.operator]} {gate.threshold}
                  </li>
                ))}
              </ul>
            </>
          )}
          <details>
            <summary>{text.parameters}</summary>
            <JsonDetails value={step.task.parameters} />
          </details>
        </li>
      ))}
    </ol>
  );
}
