import type { AuditEventFilter } from '../api/audit';
import type { AuditEventsState } from '../hooks/useAuditEvents';
import { AuditEventsTable } from './AuditEventsTable';
import { AuditEventFilters } from './AuditEventFilters';
import { CursorPagination } from './CursorPagination';
import { ErrorNotice, Loading } from './Feedback';
import { useLocale } from '../i18n/useLocale';
import { accessText } from '../i18n/access';
import { auditLogText } from '../i18n/auditLog';

/** 利用者が付けた絞り込みがあるか。全体のログの「ログインを隠す」は既定の条件として数える。 */
function isNarrowed(filter: AuditEventFilter, isGlobal: boolean): boolean {
  const { hideSignIns, ...conditions } = filter;
  return Object.values(conditions).some(Boolean) || (isGlobal && Boolean(hideSignIns));
}

/**
 * 1ページずつ読む監査ログ。絞り込みと、読み込み中・エラーの表示、ページ送りを含む。Projectの
 * 設定と全体管理（`showProject`、全体のログ）で使う。
 */
export function AuditEventLog({
  audit,
  showProject = false,
}: {
  audit: AuditEventsState;
  showProject?: boolean;
}) {
  useLocale();
  const narrowed = isNarrowed(audit.filter, showProject);
  const isEmptyLog = !audit.loading && !audit.error && !audit.items.length && !narrowed;
  const hasPages = audit.pageNumber > 1 || audit.hasNextPage;
  return (
    <>
      {/* まだ記録の無いログでは、絞り込む対象が無いので帯を出さない。 */}
      {!isEmptyLog && (
        <AuditEventFilters filter={audit.filter} onChange={audit.setFilter} isGlobal={showProject} />
      )}
      <ErrorNotice message={audit.error} retry={audit.reload} />
      {audit.loading ? (
        <Loading />
      ) : audit.error ? null : (
        <AuditEventsTable
          events={audit.items}
          empty={narrowed ? auditLogText.auditNoMatches : accessText.auditEmpty}
          isGlobal={showProject}
        />
      )}
      {hasPages && !audit.error && (
        <CursorPagination
          summary={auditLogText.auditPageSize(audit.pageSize)}
          pageNumber={audit.pageNumber}
          hasNextPage={audit.hasNextPage}
          onFirst={audit.showFirstPage}
          onPrevious={audit.showPreviousPage}
          onNext={audit.showNextPage}
        />
      )}
    </>
  );
}
