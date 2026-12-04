import { useLocale } from '../i18n/useLocale';
import { auditLogText } from '../i18n/auditLog';

/** 監査ログの期間（始めの日と終わりの日。どちらもその日を含む）。絞り込みの帯の1項目。 */
export function AuditPeriodFilter({
  fromDate,
  toDate,
  onChange,
}: {
  fromDate: string;
  toDate: string;
  onChange: (period: { fromDate?: string; toDate?: string }) => void;
}) {
  useLocale();
  return (
    <div className="toolbar-item audit-period" role="group" aria-label={auditLogText.auditPeriod}>
      <span aria-hidden>{auditLogText.auditPeriod}</span>
      <input
        type="date"
        aria-label={auditLogText.auditPeriodFrom}
        value={fromDate}
        max={toDate || undefined}
        onChange={(event) => onChange({ fromDate: event.target.value || undefined, toDate: toDate || undefined })}
      />
      <span aria-hidden>{auditLogText.auditPeriodSeparator}</span>
      <input
        type="date"
        aria-label={auditLogText.auditPeriodTo}
        value={toDate}
        min={fromDate || undefined}
        onChange={(event) => onChange({ fromDate: fromDate || undefined, toDate: event.target.value || undefined })}
      />
    </div>
  );
}
