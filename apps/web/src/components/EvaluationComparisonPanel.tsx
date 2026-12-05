import { useId } from 'react';
import { Link } from 'react-router-dom';
import type {
  EvaluationComparison,
  EvaluationComparisonStatus,
  MetricComparison,
  MetricValueSource,
  Model,
  ModelAutomationRule,
  ModelVersion,
} from '@mmt/contracts';
import type { useEvaluationComparison } from '../hooks/useEvaluationComparison';
import type { EvaluationBaseline } from '../hooks/useEvaluationBaseline';
import { decodeBaselineChoice, encodeBaselineChoice } from '../lib/evaluationBaseline';
import { isSystemMetricKey } from '../lib/systemMetricKeys';
import {
  defaultBaselineAlias,
  formatDelta,
  formatMetricValue,
  formatRelativeDelta,
} from '../lib/evaluationComparisonDisplay';
import { ResponsiveTable } from './ResponsiveTable';
import { MetricNameWithBreaks } from './MetricNameWithBreaks';
import { Resource } from './Feedback';
import { DetailsList } from './JsonDetails';
import { RunNameLink } from './RunNameLink';
import { CodeVersionNameLink } from './CodeVersionNameLink';
import { DatasetVersionNameLinks } from './DatasetVersionNameLinks';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { evaluationTextTemplates } from '../i18n/evaluation';

const statusMessages: Record<Exclude<EvaluationComparisonStatus, 'ok'>, string> = {
  get baseline_missing() { return text.comparisonBaselineMissing; },
  get baseline_not_evaluated() { return text.comparisonBaselineNotEvaluated; },
  get candidate_not_evaluated() { return text.comparisonCandidateNotEvaluated; },
};

const sourceLabels: Record<MetricValueSource, string> = {
  get run_latest() { return text.metricSourceRunLatest; },
};

function OptionalRunLink({ projectId, runId }: { projectId: string; runId: string | null }) {
  useLocale();
  return runId ? <RunNameLink projectId={projectId} runId={runId} /> : <>—</>;
}

function ComparisonConditions({
  projectId,
  comparison,
  versionLabel,
  rules,
}: {
  projectId: string;
  comparison: EvaluationComparison;
  versionLabel: (versionId: string) => string;
  rules: readonly ModelAutomationRule[];
}) {
  useLocale();
  const rule = rules.find((item) => item.id === comparison.evaluationRuleId);
  return (
    <DetailsList
      entries={[
        [
          text.baselineVersion,
          comparison.baselineVersionId ? (
            <Link
              className="mono"
              to={`/projects/${projectId}/models?version=${comparison.baselineVersionId}`}
            >
              {versionLabel(comparison.baselineVersionId)}
            </Link>
          ) : (
            '—'
          ),
        ],
        [
          text.referenceDatasets,
          comparison.referenceDatasetVersionIds.length ? (
            <DatasetVersionNameLinks
              projectId={projectId}
              versionIds={comparison.referenceDatasetVersionIds}
            />
          ) : (
            text.noReferenceDatasets
          ),
        ],
        [
          text.evaluationCodeVersion,
          comparison.codeVersionId ? (
            <CodeVersionNameLink projectId={projectId} codeVersionId={comparison.codeVersionId} />
          ) : (
            '—'
          ),
        ],
        // 削除されたルールもidは残るが、名前はもう引けない。
        [text.evaluationRule, rule?.name ?? comparison.evaluationRuleId ?? text.none],
        [
          text.candidateEvaluationRun,
          <OptionalRunLink projectId={projectId} runId={comparison.candidateRunId} />,
        ],
        [
          text.baselineEvaluationRun,
          <OptionalRunLink projectId={projectId} runId={comparison.baselineRunId} />,
        ],
      ]}
    />
  );
}

function describeSources(source: MetricComparison['source']): string {
  const labels = [source.candidate, source.baseline].map((value) =>
    value ? sourceLabels[value] : '—',
  );
  return labels[0] === labels[1] ? labels[0]! : `${labels[0]} / ${labels[1]}`;
}

// 差は良し悪しの色を付けずに出す。高い方が良いかどうかは昇格policyが決めるもので、
// このパネルではない。
function MetricComparisonTable({ metrics }: { metrics: MetricComparison[] }) {
  useLocale();
  return (
    <ResponsiveTable
      rows={metrics}
      rowKey={(metric) => metric.key}
      empty={text.noComparedMetrics}
      columns={[
        // 長いメトリクス名は区切りの直後で折り返し、スマートフォンでも差と行の開閉ボタンが見えるようにする。
        {
          key: 'name',
          priority: 'primary',
          header: text.metricName,
          className: 'evaluation-metric-name',
          render: (metric) => <MetricNameWithBreaks name={metric.key} />,
        },
        {
          key: 'candidate',
          priority: 'primary',
          header: text.metricCandidate,
          className: 'mono',
          render: (metric) => formatMetricValue(metric.candidate, metric.candidateStatus),
        },
        {
          key: 'baseline',
          priority: 'secondary',
          header: text.metricBaseline,
          className: 'mono',
          render: (metric) => formatMetricValue(metric.baseline, metric.baselineStatus),
        },
        {
          key: 'delta',
          priority: 'primary',
          header: text.metricDelta,
          className: 'mono',
          render: (metric) => formatDelta(metric.delta),
        },
        {
          key: 'relative-delta',
          priority: 'secondary',
          header: text.metricRelativeDelta,
          className: 'mono',
          render: (metric) => formatRelativeDelta(metric.relativeDelta),
        },
        { key: 'source', priority: 'secondary', header: text.metricSource, render: (metric) => describeSources(metric.source) },
      ]}
    />
  );
}

/**
 * モデルバージョンの最新の評価を、aliasか直接の指定で選んだ基準のバージョンの評価と比べる。
 * 正解セットと評価コードが同じものどうしで比べる。置くのはこれを持つページで、基準の選択もその
 * ページが持ち、メトリクスの集約が同じ基準を使うようにする。
 */
export function EvaluationComparisonPanel({
  projectId,
  model,
  candidateVersionId,
  versions,
  versionLabel,
  baseline,
  evaluationComparison,
  rules,
}: {
  projectId: string;
  model: Pick<Model, 'aliases'>;
  candidateVersionId: string;
  versions: readonly ModelVersion[];
  versionLabel: (versionId: string) => string;
  baseline: EvaluationBaseline;
  // ページのuseEvaluationComparisonから受け取り、ページの再読み込みでこちらも新しくなるようにする。
  evaluationComparison: ReturnType<typeof useEvaluationComparison>;
  /** 比較に使った評価ルールの名前を引く。 */
  rules: readonly ModelAutomationRule[];
}) {
  useLocale();
  const { comparison } = evaluationComparison;
  const selectId = useId();
  const aliasNames = Object.keys(model.aliases).sort();
  const otherVersions = versions.filter((version) => version.id !== candidateVersionId);
  const defaultAlias = defaultBaselineAlias(model.aliases);
  const fellBackFromAlias =
    baseline.isDefault &&
    baseline.choice?.kind === 'version' &&
    defaultAlias !== null &&
    model.aliases[defaultAlias] === candidateVersionId;
  return (
    <section className="automation-panel" aria-label={text.evaluationComparison}>
      <div className="section-heading">
        <h2>{text.evaluationComparison}</h2>
      </div>
      <div className="field">
        <label htmlFor={selectId}>{text.baselineChoice}</label>
        <select
          id={selectId}
          value={encodeBaselineChoice(baseline.choice)}
          disabled={!aliasNames.length && !otherVersions.length}
          onChange={(event) => baseline.select(decodeBaselineChoice(event.target.value))}
        >
          {!baseline.choice && <option value="">{text.noModelAliases}</option>}
          {aliasNames.length > 0 && (
            <optgroup label={text.baselineChoiceAliasGroup}>
              {aliasNames.map((alias) => (
                <option key={alias} value={encodeBaselineChoice({ kind: 'alias', alias })}>
                  {evaluationTextTemplates.baselineAliasOption(
                    alias,
                    versionLabel(model.aliases[alias]!),
                  )}
                </option>
              ))}
            </optgroup>
          )}
          {otherVersions.length > 0 && (
            <optgroup label={text.baselineChoiceVersionGroup}>
              {otherVersions.map((version) => (
                <option
                  key={version.id}
                  value={encodeBaselineChoice({ kind: 'version', versionId: version.id })}
                >
                  {versionLabel(version.id)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
      {fellBackFromAlias && defaultAlias && (
        <p className="muted">{evaluationTextTemplates.baselineFallbackHint(defaultAlias)}</p>
      )}
      {baseline.versionId === candidateVersionId && (
        <div className="notice" role="status">
          <span>{text.baselineIsCandidate}</span>
        </div>
      )}
      <Resource query={comparison}>
        {(value) => (
          <>
            {value.status !== 'ok' && (
              <div className="notice" role="status">
                <span>{statusMessages[value.status]}</span>
              </div>
            )}
            <h3>{text.comparisonConditions}</h3>
            <ComparisonConditions
              projectId={projectId}
              comparison={value}
              versionLabel={versionLabel}
              rules={rules}
            />
            <MetricComparisonTable
              metrics={value.metrics.filter((metric) => !isSystemMetricKey(metric.key))}
            />
          </>
        )}
      </Resource>
    </section>
  );
}
