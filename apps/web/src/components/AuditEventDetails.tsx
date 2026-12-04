import type { AuditEvent } from '@mmt/contracts';
import { DetailsList } from './JsonDetails';
import { auditDetailEntries } from '../lib/auditEventDetails';
import { useLocale } from '../i18n/useLocale';

/** 監査イベントのdetails。項目名を言葉にし、IDは今の名前で出す（元のIDはtitleで見られる）。 */
export function AuditEventDetails({ event }: { event: AuditEvent }) {
  useLocale();
  const entries = auditDetailEntries(event);
  if (!entries.length) return <>—</>;
  return (
    <DetailsList
      entries={entries.map((entry) => [
        entry.label,
        <span title={entry.ids.join(', ') || undefined}>{entry.value}</span>,
      ])}
    />
  );
}
