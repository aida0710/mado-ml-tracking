import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import { REPORT_TITLE_MAX_LENGTH, type Report } from '@mmt/contracts';
import { reportsApi } from '../api/reports';
import { useProject } from '../hooks/useProject';
import { useSettledValue } from '../hooks/useSettledValue';
import { useReportList } from '../hooks/useReports';
import { PageHeader } from '../components/PageHeader';
import { ResponsiveTable } from '../components/ResponsiveTable';
import { ErrorNotice, Loading } from '../components/Feedback';
import { ListFilterBar, ListFilterCheckbox, ListFilterSearch } from '../components/ListFilters';
import { FormDialog } from '../components/FormDialog';
import { formatDate } from '../lib/format';
import type { ReportPageLocationState } from './ReportPage';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

const SHOW_ARCHIVED_PARAM = 'archived';
// キーを押すたびにAPIへ問い合わせない。入力が止まってから探す。
const SEARCH_SETTLE_MS = 300;

/** Projectの共有レポート。編集できる人はここで作り、そのままエディタで続ける。 */
export function ReportsPage() {
  useLocale();
  const { project, canEdit } = useProject();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const includeArchived = params.get(SHOW_ARCHIVED_PARAM) === '1';
  const [isCreating, setCreating] = useState(false);
  const [searchText, setSearchText] = useState('');
  const { settled: search } = useSettledValue(searchText.trim(), SEARCH_SETTLE_MS);
  const reports = useReportList(project.id, { includeArchived, search });
  const reportPath = (report: Report) => `/projects/${project.id}/reports/${report.id}`;

  return (
    <section className="page reports-page" data-testid="reports-page">
      <PageHeader
        title={text.reports}
        eyebrow={project.name}
        actions={
          <>
            {canEdit && (
              <button className="button primary" onClick={() => setCreating(true)}>
                <Plus size={15} />
                {text.reportNew}
              </button>
            )}
            <button className="icon-button" aria-label={text.refresh} onClick={reports.reload}>
              <RefreshCw size={17} />
            </button>
          </>
        }
      />
      <ListFilterBar label={text.reportFilters}>
        <ListFilterSearch label={text.reportSearch} value={searchText} onChange={setSearchText} />
        <ListFilterCheckbox
          label={text.reportShowArchived}
          checked={includeArchived}
          onChange={(checked) => setParams(checked ? { [SHOW_ARCHIVED_PARAM]: '1' } : {})}
        />
      </ListFilterBar>
      <ErrorNotice message={reports.error} retry={reports.reload} />
      {reports.loading && !reports.items.length ? (
        <Loading />
      ) : (
        <ResponsiveTable
          rows={reports.items}
          rowKey={(report) => report.id}
          empty={search ? text.noResults : text.reportNone}
          columns={[
            {
              key: 'title',
              header: text.reportTitle,
              priority: 'primary',
              className: 'break-word',
              render: (report) => <Link to={reportPath(report)}>{report.title}</Link>,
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
            {
              key: 'revision',
              header: text.reportRevision,
              priority: 'secondary',
              className: 'mono',
              render: (report) => textTemplates.reportRevisionLabel(report.currentRevision),
            },
            ...(includeArchived
              ? [
                  {
                    key: 'state',
                    header: text.status,
                    priority: 'secondary' as const,
                    render: (report: Report) => (report.archivedAt ? text.reportArchived : text.reportActive),
                  },
                ]
              : []),
          ]}
        />
      )}
      {reports.hasMore && (
        <button className="button small" disabled={reports.loading} onClick={reports.loadMore}>
          {text.loadMore}
        </button>
      )}
      {isCreating && (
        <FormDialog
          title={text.reportNew}
          submitLabel={text.create}
          fields={[{ name: 'title', label: text.reportTitle, required: true, maxLength: REPORT_TITLE_MAX_LENGTH }]}
          onSubmit={(values) => reportsApi.create(project.id, { title: String(values.title).trim(), blocks: [] })}
          onSaved={(created) => {
            const state: ReportPageLocationState = { edit: true };
            navigate(`/projects/${project.id}/reports/${created.report.id}`, { state });
          }}
          onClose={() => setCreating(false)}
        />
      )}
    </section>
  );
}
