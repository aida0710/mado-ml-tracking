import { BackToListLink } from '../components/BackToListLink';
import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, History, Pencil, RefreshCw } from 'lucide-react';
import type { ReportRevisionSummary } from '@mmt/contracts';
import { reportsApi } from '../api/reports';
import { useAuth } from '../hooks/useAuth';
import { useMutation } from '../hooks/useMutation';
import { useProject } from '../hooks/useProject';
import { useReportDetail } from '../hooks/useReport';
import { PageHeader } from '../components/PageHeader';
import { ProjectBreadcrumb } from '../components/ProjectBreadcrumb';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Empty, ErrorNotice, Resource } from '../components/Feedback';
import { CommentThread } from '../components/comments/CommentThread';
import { ReportBlockView } from '../components/reports/ReportBlockView';
import { ReportEditor } from '../components/reports/ReportEditor';
import { ReportRevisionHistory } from '../components/reports/ReportRevisionHistory';
import { formatDate } from '../lib/format';
import { snapshotsByBlockId } from '../lib/reportBlocks';
import { REPORT_REVISION_PARAM, parseRevisionParam, reportRevisionUrl } from '../lib/reportUrl';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

/** すぐにエディタを開くための遷移のstate。レポートを作ったときに付ける。 */
export interface ReportPageLocationState {
  edit?: boolean;
}

/**
 * レポート。ブロック、バージョンの履歴、コメントのスレッド。`?revision=`は過去のバージョンを
 * 読み取り専用で見せる。編集できる人は最新のバージョンをその場で編集する。
 */
export function ReportPage() {
  useLocale();
  const { reportId = '' } = useParams();
  const { project, canEdit, isProjectAdmin } = useProject();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const requestedRevision = parseRevisionParam(params.get(REPORT_REVISION_PARAM));
  const [isEditing, setEditing] = useState(() => (location.state as ReportPageLocationState | null)?.edit === true);
  const [isHistoryOpen, setHistoryOpen] = useState(requestedRevision !== undefined);
  const [restoring, setRestoring] = useState<ReportRevisionSummary | null>(null);
  const [isArchiving, setArchiving] = useState(false);
  const unarchiving = useMutation();
  const { document, snapshots } = useReportDetail(project.id, reportId, requestedRevision);

  function showRevision(revision: number | undefined) {
    setParams(revision === undefined ? {} : { [REPORT_REVISION_PARAM]: String(revision) });
  }
  function afterSave() {
    setEditing(false);
    showRevision(undefined);
    // 保存したバージョンをスナップショットごと読み直す。保存の応答にはスナップショットが無い。
    document.reload();
  }

  return (
    <section className="page report-page" data-testid="report-page">
      <Resource
        query={document}
        notFoundAction={<BackToListLink to={`/projects/${project.id}/reports`} listName={text.reports} />}
      >
        {({ report, revision }) => {
          const isCurrent = revision.revision === report.currentRevision;
          const isArchived = report.archivedAt !== null;
          const canEditReport = canEdit && !isArchived;
          const canArchive = isProjectAdmin || (canEdit && report.createdBy.id === user.id);
          const snapshotMap = snapshotsByBlockId(snapshots.value ?? []);
          const isEditorOpen = isEditing && isCurrent;
          return (
            <>
              <PageHeader
                eyebrow={<ProjectBreadcrumb parents={[{ to: `/projects/${project.id}/reports`, label: text.reports }]} />}
                title={revision.title}
                description={textTemplates.reportUpdatedSummary(
                  revision.revision,
                  revision.createdBy.displayName,
                  formatDate(revision.createdAt),
                )}
                actions={
                  <>
                    {canEditReport && isCurrent && !isEditing && (
                      <button className="button primary" onClick={() => setEditing(true)}>
                        <Pencil size={15} />
                        {text.reportEdit}
                      </button>
                    )}
                    <button
                      className={`button ${isHistoryOpen ? 'active' : ''}`}
                      aria-pressed={isHistoryOpen}
                      onClick={() => setHistoryOpen(!isHistoryOpen)}
                    >
                      <History size={15} />
                      {text.reportHistory}
                    </button>
                    {canArchive && !isEditing && !isArchived && (
                      <button className="button" onClick={() => setArchiving(true)}>
                        <Archive size={15} />
                        {text.reportArchive}
                      </button>
                    )}
                    {canArchive && isArchived && (
                      <button
                        className="button"
                        disabled={unarchiving.pending}
                        onClick={() =>
                          void unarchiving.run(() => reportsApi.unarchive(project.id, report.id)).then(document.reload)
                        }
                      >
                        <ArchiveRestore size={15} />
                        {text.reportUnarchive}
                      </button>
                    )}
                    <button className="icon-button" aria-label={text.refresh} onClick={document.reload}>
                      <RefreshCw size={17} />
                    </button>
                  </>
                }
              />
              <ErrorNotice message={unarchiving.error} />
              {isArchived && <div className="notice report-archived-notice">{text.reportArchivedNotice}</div>}
              {!isCurrent && (
                <div className="notice report-past-notice" data-testid="report-past-notice">
                  <span>{textTemplates.reportShowingRevision(revision.revision, report.currentRevision)}</span>
                  <button className="button small" onClick={() => showRevision(undefined)}>
                    {text.reportLatest}
                  </button>
                </div>
              )}
              <div className={`report-layout ${isHistoryOpen ? 'with-history' : ''}`}>
                <div className="report-body">
                  {isEditorOpen ? (
                    <ReportEditor
                      // 読み直したバージョンでは新しく編集を始める。
                      key={revision.revision}
                      projectId={project.id}
                      document={{ report, revision }}
                      snapshots={snapshots.value ?? []}
                      onSaved={afterSave}
                      onCancel={() => setEditing(false)}
                      onReloadLatest={document.reload}
                    />
                  ) : revision.blocks.length === 0 ? (
                    <Empty>{text.reportEmpty}</Empty>
                  ) : (
                    revision.blocks.map((block) => (
                      <ReportBlockView
                        key={block.id}
                        projectId={project.id}
                        block={block}
                        snapshot={snapshotMap.get(block.id)}
                        snapshotState={snapshots}
                      />
                    ))
                  )}
                </div>
                {isHistoryOpen && (
                  <aside className="report-history-aside">
                    <ReportRevisionHistory
                      projectId={project.id}
                      reportId={report.id}
                      currentRevision={report.currentRevision}
                      shownRevision={revision.revision}
                      onShow={(shown) => showRevision(shown === report.currentRevision ? undefined : shown)}
                      onRestore={canEditReport && !isEditing ? setRestoring : undefined}
                      revisionUrl={(shown) =>
                        reportRevisionUrl({ origin: window.location.origin, projectId: project.id, reportId: report.id, revision: shown })
                      }
                    />
                  </aside>
                )}
              </div>
              {/* 編集中は外さず隠す。ボタンがエディタのものと紛らわしく、コメントの下書きは
                  エディタを開いても残す必要があるため。 */}
              <div hidden={isEditorOpen}>
                <CommentThread projectId={project.id} targetType="report" targetId={report.id} />
              </div>
              {restoring && (
                <ConfirmDialog
                  title={text.reportRestoreTitle}
                  message={textTemplates.reportRestoreMessage(restoring.revision)}
                  confirmLabel={text.reportRestore}
                  onConfirm={() =>
                    reportsApi.restore(project.id, report.id, { revision: restoring.revision })
                  }
                  onConfirmed={() => {
                    setRestoring(null);
                    showRevision(undefined);
                    document.reload();
                  }}
                  onClose={() => setRestoring(null)}
                />
              )}
              {isArchiving && (
                <ConfirmDialog
                  title={text.reportArchiveTitle}
                  message={text.reportArchiveMessage}
                  confirmLabel={text.reportArchive}
                  onConfirm={() => reportsApi.archive(project.id, report.id)}
                  onConfirmed={() => {
                    setArchiving(false);
                    navigate(`/projects/${project.id}/reports`);
                  }}
                  onClose={() => setArchiving(false)}
                />
              )}
            </>
          );
        }}
      </Resource>
    </section>
  );
}
