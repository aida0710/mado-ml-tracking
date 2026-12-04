import type { AuditEvent } from '@mmt/contracts';
import { Link } from 'react-router-dom';
import { auditResourceView } from '../lib/auditResource';
import { useLocale } from '../i18n/useLocale';

// 名前の分からない対象のIDは、最初の区切りだけを出す（全体はtitleで見られる）。
const SHORT_ID_LENGTH = 8;

/**
 * 監査ログの「対象」。種類を小さく添えて名前を出し、開ける画面があればリンクにする。IDは
 * titleで見られる。
 */
export function AuditResourceLabel({
  event,
  linksAdminScreens,
}: {
  event: AuditEvent;
  linksAdminScreens: boolean;
}) {
  useLocale();
  const { typeLabel, name, path } = auditResourceView(event, { linksAdminScreens });
  const id = event.resourceId ?? undefined;
  return (
    <span className="audit-resource">
      <span className="audit-resource-type">{typeLabel}</span>
      {name !== null ? (
        path ? (
          <Link to={path} title={id}>
            {name}
          </Link>
        ) : (
          <span title={id}>{name}</span>
        )
      ) : (
        id && (
          <span className="mono muted" title={id}>
            {id.slice(0, SHORT_ID_LENGTH)}…
          </span>
        )
      )}
    </span>
  );
}
