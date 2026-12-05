import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import type { RecentModelVersion, Report, Run } from '@mmt/contracts';
import { useProject } from '../hooks/useProject';
import { useProjectOverview } from '../hooks/useProjectOverview';
import { PageHeader } from '../components/PageHeader';
import { ResponsiveTable, type ResponsiveTableColumn } from '../components/ResponsiveTable';
import { OverviewSection } from '../components/overview/OverviewSection';
import { OverviewRunTable } from '../components/overview/OverviewRunTable';
import { formatModelVersionName } from '../lib/catalogOptions';
import { creatorName } from '../lib/creatorName';
import { formatDate, formatDuration } from '../lib/format';
import { modelVersionPath } from '../lib/modelVersionPath';
import { FAILED_RUN_WINDOW_HOURS, OVERVIEW_LIST_SIZE } from '../lib/projectOverview';
import { RUN_LIST_PARAMS } from '../lib/runListUrl';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

/**
 * Projectを開いて最初に出す画面。動いているRun、最近の失敗、最近のモデルバージョンとレポートを
 * 短い一覧で並べ、それぞれの画面を回らずに今の様子が分かるようにする。
 */
export function OverviewPage() {
  useLocale();
  const { project, canEdit } = useProject();
  const overview = useProjectOverview(project.id);
  const base = `/projects/${project.id}`;
  const experimentsPath = `${base}/experiments`;
  const hasNoExperiments = overview.experiments.value?.length === 0;

  const creatorColumn: ResponsiveTableColumn<Run> = {
    key: 'creator',
    header: text.user,
    priority: 'secondary',
    className: 'overview-column-creator',
    render: creatorName,
  };

  return (
    <section className="page overview-page" data-testid="overview-page">
      <PageHeader
        title={text.overview}
        eyebrow={project.name}
        description={textTemplates.overviewDescription(OVERVIEW_LIST_SIZE)}
        actions={
          <button className="icon-button" aria-label={text.refresh} onClick={overview.reload}>
            <RefreshCw size={17} />
          </button>
        }
      />
      {hasNoExperiments && (
        <p className="notice action-notice" role="status" data-testid="overview-no-experiments">
          <span>{canEdit ? text.overviewNoExperiments : text.experimentsNoneForViewer}</span>
          <Link className="button small" to={experimentsPath}>
            {text.overviewOpenExperiments}
          </Link>
        </p>
      )}
      <OverviewSection
        title={text.overviewRunningRuns}
        listLink={{
          to: `${experimentsPath}?${RUN_LIST_PARAMS.status}=running`,
          label: text.overviewRunningRunsOpen,
        }}
        query={overview.runningRuns}
        testId="overview-running-runs"
      >
        {(runs) => (
          <OverviewRunTable
            runs={runs}
            experiments={overview.experiments.value}
            empty={text.overviewRunningRunsEmpty}
            label={text.overviewRunningRuns}
            columns={[
              {
                key: 'startedAt',
                header: text.overviewStartedAt,
                priority: 'primary',
                className: 'overview-column-date',
                render: (run) => formatDate(run.startedAt ?? run.createdAt),
              },
              {
                key: 'duration',
                header: text.duration,
                priority: 'secondary',
                className: 'overview-column-duration',
                render: (run) => formatDuration(run.startedAt ?? run.createdAt, null),
              },
              creatorColumn,
            ]}
          />
        )}
      </OverviewSection>
      <OverviewSection
        title={textTemplates.overviewFailedRuns(FAILED_RUN_WINDOW_HOURS)}
        listLink={{
          to: `${experimentsPath}?${RUN_LIST_PARAMS.status}=failed`,
          label: text.overviewFailedRunsOpen,
        }}
        query={overview.failedRuns}
        testId="overview-failed-runs"
      >
        {(runs) => (
          <OverviewRunTable
            runs={runs}
            experiments={overview.experiments.value}
            empty={text.overviewFailedRunsEmpty}
            label={textTemplates.overviewFailedRuns(FAILED_RUN_WINDOW_HOURS)}
            columns={[
              {
                key: 'endedAt',
                header: text.overviewEndedAt,
                priority: 'primary',
                className: 'overview-column-date',
                render: (run) => (run.endedAt ? formatDate(run.endedAt) : '—'),
              },
              {
                key: 'error',
                header: text.overviewError,
                priority: 'secondary',
                className: 'overview-column-error',
                // 長いエラーは2行で切る。全文はRunの画面で読める。
                render: (run) =>
                  run.error ? (
                    <span className="overview-run-error" title={run.error}>
                      {run.error}
                    </span>
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
        )}
      </OverviewSection>
      <OverviewSection
        title={text.overviewModelVersions}
        listLink={{ to: `${base}/models`, label: text.overviewModelVersionsOpen }}
        query={overview.modelVersions}
        testId="overview-model-versions"
      >
        {(versions) => (
          <ResponsiveTable<RecentModelVersion>
            rows={versions}
            rowKey={(version) => version.id}
            empty={text.overviewModelVersionsEmpty}
            label={text.overviewModelVersions}
            columns={[
              {
                key: 'version',
                header: text.overviewModelVersion,
                priority: 'primary',
                className: 'break-word',
                render: (version) => (
                  <Link
                    to={modelVersionPath(project.id, {
                      modelId: version.modelId,
                      versionId: version.id,
                    })}
                  >
                    {formatModelVersionName(version.modelName, version.version)}
                  </Link>
                ),
              },
              {
                key: 'family',
                header: text.family,
                priority: 'secondary',
                render: (version) => version.family,
              },
              {
                key: 'aliases',
                header: text.aliasesHeading,
                priority: 'secondary',
                render: (version) => version.aliases.join(', ') || '—',
              },
              {
                key: 'registeredAt',
                header: text.overviewRegisteredAt,
                priority: 'primary',
                className: 'nowrap',
                render: (version) => formatDate(version.createdAt),
              },
            ]}
          />
        )}
      </OverviewSection>
      <OverviewSection
        title={text.overviewReports}
        listLink={{ to: `${base}/reports`, label: text.overviewReportsOpen }}
        query={overview.reports}
        testId="overview-reports"
      >
        {(reports) => (
          <ResponsiveTable<Report>
            rows={reports}
            rowKey={(report) => report.id}
            empty={text.reportNone}
            label={text.overviewReports}
            columns={[
              {
                key: 'title',
                header: text.reportTitle,
                priority: 'primary',
                className: 'break-word',
                render: (report) => <Link to={`${base}/reports/${report.id}`}>{report.title}</Link>,
              },
              {
                key: 'updatedBy',
                header: text.reportUpdatedBy,
                priority: 'secondary',
                render: (report) => report.updatedBy.displayName,
              },
              {
                key: 'updatedAt',
                header: text.reportUpdatedAt,
                priority: 'primary',
                className: 'nowrap',
                render: (report) => formatDate(report.updatedAt),
              },
            ]}
          />
        )}
      </OverviewSection>
    </section>
  );
}
