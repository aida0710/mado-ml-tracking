import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { ModelAutomationExecution, ModelAutomationRule } from '@mmt/contracts';
import type { ExecutionCatalog } from '../types/executionCatalog';
import { ResponsiveTable, type ResponsiveTableColumn } from './ResponsiveTable';
import { StatusBadge } from './StatusBadge';
import { formatModelVersionName } from '../lib/catalogOptions';
import { formatDate, formatDuration } from '../lib/format';
import { modelVersionPath } from '../lib/modelVersionPath';
import { automationSkipReason } from '../lib/automationSkipReason';
import { sourceRunLinkId, upstreamRunLinkId } from '../lib/automationExecutionLinks';
import { groupAutomationPipelines, type AutomationPipelineRow } from '../lib/automationPipelines';
import { canRerunExecution } from '../lib/automationRerun';
import { AutomationRerunButton } from './AutomationRerunButton';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import {
  automationOutcomeLabels,
  automationSkipReasonLabels,
  automationText,
} from '../i18n/automation';

function outcomeLabel(execution: ModelAutomationExecution): string {
  const skipReason = automationSkipReason(execution);
  return skipReason
    ? automationSkipReasonLabels[skipReason]
    : automationOutcomeLabels[execution.status];
}

/**
 * 結果と、その下にルールが失敗した理由。これでエラーの列を別に設けずに済む。学習のRunを待っている
 * か、学習のRunが原因で起動しなかったときは、そのRunへのリンクを添える。
 */
function OutcomeCell({ execution, base }: { execution: ModelAutomationExecution; base: string }) {
  useLocale();
  const sourceRunId = sourceRunLinkId(execution);
  return (
    <span className="automation-outcome">
      <span title={execution.status === 'pending' ? automationText.pendingHint : undefined}>
        {outcomeLabel(execution)}
      </span>
      {execution.error && (
        <span className="automation-error" title={execution.error}>
          {execution.error}
        </span>
      )}
      {sourceRunId && <Link to={`${base}/runs/${sourceRunId}`}>{automationText.sourceRun}</Link>}
    </span>
  );
}

/**
 * 開始したRunとJobの状態を1つのセルに出す。それぞれ列にすると表の幅が広くなりすぎた。「Run」
 * 「Job」の名前をそれぞれを開くリンクにし、開くためだけのリンクを別に並べない。
 */
function RunAndJobStatus({ execution, base }: { execution: ModelAutomationExecution; base: string }) {
  useLocale();
  const hasRun = Boolean(execution.runId || execution.runStatus);
  const hasJob = Boolean(execution.jobId || execution.jobStatus);
  if (!hasRun && !hasJob) return <>—</>;
  return (
    <span className="automation-statuses">
      {hasRun && (
        <span>
          {execution.runId ? (
            <Link to={`${base}/runs/${execution.runId}`} aria-label={text.automationRun}>
              {automationText.runLabel}
            </Link>
          ) : (
            automationText.runLabel
          )}{' '}
          {execution.runStatus && <StatusBadge status={execution.runStatus} />}
        </span>
      )}
      {hasJob && (
        <span>
          {execution.jobId ? (
            <Link to={`${base}/jobs?job=${execution.jobId}`} aria-label={text.automationJob}>
              {automationText.jobLabel}
            </Link>
          ) : (
            automationText.jobLabel
          )}{' '}
          {execution.jobStatus && <StatusBadge status={execution.jobStatus} />}
        </span>
      )}
    </span>
  );
}

/** 段。上流の実行の行が表に無いときは、この段を始めた上流のRunへのリンクを下に添える。 */
function StageCell({
  row,
  upstreamRunId,
  base,
}: {
  row: AutomationPipelineRow;
  upstreamRunId: string | null;
  base: string;
}) {
  useLocale();
  const label = automationText.stageLabel(row.stage);
  return (
    <>
      {row.isPipelineStart ? label : `└ ${label}`}
      {upstreamRunId && (
        <small>
          <Link to={`${base}/runs/${upstreamRunId}`}>{automationText.triggerRun}</Link>
        </small>
      )}
    </>
  );
}

function RuleCell({
  execution,
  ruleName,
}: {
  execution: ModelAutomationExecution;
  ruleName: string;
}) {
  useLocale();
  return (
    <span>
      {ruleName}
      {execution.source === 'manual' && (
        <>
          {' '}
          <span className="status-badge status-neutral">{automationText.manual}</span>
        </>
      )}
      {execution.attempt > 1 && (
        <span className="muted"> · {automationText.attemptLabel(execution.attempt)}</span>
      )}
      {execution.retryOfExecutionId && (
        <span className="muted"> · {automationText.retryOf(execution.attempt - 1)}</span>
      )}
    </span>
  );
}

function ModelVersionLink({
  projectId,
  modelVersionId,
  catalog,
}: {
  projectId: string;
  modelVersionId: string;
  catalog?: ExecutionCatalog;
}) {
  useLocale();
  const version = catalog?.modelVersions.find((item) => item.id === modelVersionId);
  const modelName = catalog?.models.find((model) => model.id === version?.modelId)?.name;
  // バージョンの画面にはモデルのidが要る。カタログが無いときは、Modelsの画面にバージョンを探させる。
  if (!version || !modelName)
    return <Link to={`/projects/${projectId}/models?version=${modelVersionId}`}>{modelVersionId}</Link>;
  const label = formatModelVersionName(modelName, version.version);
  // 長いモデル名は数行で切り、1行がスマートフォンの画面を埋めないようにする。
  return (
    <Link
      title={label}
      to={modelVersionPath(projectId, { modelId: version.modelId, versionId: version.id })}
    >
      <span className="automation-version">{label}</span>
    </Link>
  );
}

/**
 * 自動実行の実行履歴をパイプラインごとにまとめて並べる。'project'の表示はすべてのバージョンを
 * 並べる。'version'の表示は1つのバージョンの履歴なので、バージョンの列を省き、ルールの種類と
 * Runの所要時間を足す。onRerunは、ルールをもう一度適用してよいProject adminにだけ渡す。
 */
export function AutomationExecutionsTable({
  executions,
  rules,
  projectId,
  catalog,
  variant = 'project',
  onRerun,
}: {
  executions: ModelAutomationExecution[];
  rules: ModelAutomationRule[];
  projectId: string;
  catalog?: ExecutionCatalog;
  variant?: 'project' | 'version';
  onRerun?: () => void;
}) {
  useLocale();
  const base = `/projects/${projectId}`;
  const rows = groupAutomationPipelines(executions, rules);
  const shownExecutions = rows.map((row) => row.execution);
  const column = (render: (execution: ModelAutomationExecution) => ReactNode) =>
    (row: AutomationPipelineRow) => render(row.execution);
  const ruleOf = (execution: ModelAutomationExecution) =>
    rules.find((rule) => rule.id === execution.ruleId);
  const versionColumns: ResponsiveTableColumn<AutomationPipelineRow>[] =
    variant === 'version'
      ? [
          {
            key: 'kind',
            priority: 'secondary',
            header: text.kind,
            render: column((execution) => {
              const rule = ruleOf(execution);
              return rule ? text[rule.kind] : '—';
            }),
          },
        ]
      : [
          {
            key: 'model',
            // スマートフォンの行にも残す。残さないと、違うバージョンの行が同じに見える。
            priority: 'primary',
            // どのセルにもモデル名が入るので、見出しは短い語で足りる。
            header: text.version,
            render: column((execution) => (
              <ModelVersionLink
                projectId={projectId}
                modelVersionId={execution.modelVersionId}
                catalog={catalog}
              />
            )),
          },
        ];
  const durationColumns: ResponsiveTableColumn<AutomationPipelineRow>[] =
    variant === 'version'
      ? [
          {
            key: 'duration',
            priority: 'secondary',
            header: text.duration,
            className: 'nowrap',
            render: column((execution) =>
              formatDuration(execution.runStartedAt ?? null, execution.runEndedAt ?? null),
            ),
          },
        ]
      : [];
  const rerunColumns: ResponsiveTableColumn<AutomationPipelineRow>[] = onRerun
    ? [
        {
          key: 'rerun',
          priority: 'secondary',
          header: automationText.rerun,
          render: column((execution) => {
            const rule = ruleOf(execution);
            return rule && canRerunExecution(execution, rule) ? (
              <AutomationRerunButton
                execution={execution}
                rule={rule}
                projectId={projectId}
                onRerun={onRerun}
              />
            ) : null;
          }),
        },
      ]
    : [];
  return (
    <ResponsiveTable
      rows={rows}
      rowKey={(row) => row.execution.id}
      empty={text.automationNoExecutions}
      columns={[
        {
          key: 'stage',
          priority: 'primary',
          header: automationText.stage,
          className: 'nowrap',
          render: (row) => (
            <StageCell
              row={row}
              upstreamRunId={upstreamRunLinkId(row.execution, shownExecutions)}
              base={base}
            />
          ),
        },
        {
          key: 'created',
          priority: 'secondary',
          header: text.created,
          render: column((execution) => formatDate(execution.createdAt)),
        },
        {
          key: 'rule',
          priority: 'primary',
          header: text.automationRule,
          render: column((execution) => (
            <RuleCell execution={execution} ruleName={ruleOf(execution)?.name ?? execution.ruleId} />
          )),
        },
        ...versionColumns,
        {
          key: 'outcome',
          priority: 'primary',
          header: text.automationOutcome,
          render: column((execution) => <OutcomeCell execution={execution} base={base} />),
        },
        {
          key: 'status',
          priority: 'secondary',
          header: automationText.runAndJobStatus,
          render: column((execution) => <RunAndJobStatus execution={execution} base={base} />),
        },
        ...durationColumns,
        ...rerunColumns,
      ]}
    />
  );
}
