import { useState } from 'react';
import { useProject } from '../hooks/useProject';
import { useAuditEvents } from '../hooks/useAuditEvents';
import { AuditEventLog } from './AuditEventLog';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * Project adminに向けた、Projectの設定の監査ログ。設定のページで一番長い節（10件で画面1つ分を超える）
 * なので畳んでおき、開いたときに初めて読む。一度開いたら、畳んでも絞り込みとページはそのまま残す。
 */
export function ProjectAuditSection() {
  useLocale();
  const { project } = useProject();
  const [hasOpened, setHasOpened] = useState(false);
  const audit = useAuditEvents(hasOpened ? { projectId: project.id } : null);
  return (
    <section className="settings-section">
      <div className="section-heading">
        <h2>{text.auditEvents}</h2>
      </div>
      <details
        className="project-audit-events"
        onToggle={(event) => {
          if (event.currentTarget.open) setHasOpened(true);
        }}
      >
        <summary>{text.projectAuditEventsShow}</summary>
        {hasOpened && <AuditEventLog audit={audit} />}
      </details>
    </section>
  );
}
