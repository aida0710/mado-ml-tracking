import type { AuditEvent } from '@mmt/contracts';
import type { AuditEventFilter } from '../api/audit';
import { AuditPeriodFilter } from './AuditPeriodFilter';
import { AuditProjectFilter } from './AuditProjectFilter';
import { ListFilterBar, ListFilterCheckbox, ListFilterSearch, ListFilterSelect } from './ListFilters';
import { auditActionOptions } from '../lib/auditEventDisplay';
import { useLocale } from '../i18n/useLocale';
import { accessText } from '../i18n/access';
import { auditLogText } from '../i18n/auditLog';

const OUTCOMES: AuditEvent['outcome'][] = ['success', 'denied', 'failure'];
const outcomeLabels: Record<AuditEvent['outcome'], string> = {
  get success() { return accessText.auditOutcomeSuccess; },
  get denied() { return accessText.auditOutcomeDenied; },
  get failure() { return accessText.auditOutcomeFailure; },
};

/**
 * 監査ログを、操作者・操作・結果・期間で絞り込む。全体のログ（`isGlobal`）では、Projectでも絞り、
 * 大半を占めるログインの記録の表示と非表示も切り替える。
 */
export function AuditEventFilters({
  filter,
  onChange,
  isGlobal,
}: {
  filter: AuditEventFilter;
  onChange: (filter: AuditEventFilter) => void;
  /** ログインはどのProjectにも属さないので、隠す対象があるのは全体のログだけ。 */
  isGlobal: boolean;
}) {
  useLocale();
  return (
    <ListFilterBar label={accessText.auditFilters} className="audit-filters">
      <ListFilterSearch
        label={auditLogText.auditActorSearch}
        placeholder={auditLogText.auditActorSearchPlaceholder}
        value={filter.actor ?? ''}
        onChange={(actor) => onChange({ ...filter, actor: actor || undefined })}
      />
      {isGlobal && (
        <AuditProjectFilter
          projectId={filter.projectId ?? ''}
          onChange={(projectId) => onChange({ ...filter, projectId })}
        />
      )}
      <ListFilterSelect<string>
        label={accessText.auditAction}
        value={filter.action ?? ''}
        options={[{ value: '', label: auditLogText.auditActionAll }, ...auditActionOptions()]}
        onChange={(action) => onChange({ ...filter, action: action || undefined })}
      />
      <ListFilterSelect<AuditEvent['outcome']>
        label={accessText.auditOutcome}
        value={filter.outcome ?? ''}
        options={[
          { value: '', label: accessText.auditOutcomeAll },
          ...OUTCOMES.map((outcome) => ({ value: outcome, label: outcomeLabels[outcome] })),
        ]}
        onChange={(outcome) => onChange({ ...filter, outcome: outcome || undefined })}
      />
      <AuditPeriodFilter
        fromDate={filter.fromDate ?? ''}
        toDate={filter.toDate ?? ''}
        onChange={(period) => onChange({ ...filter, ...period })}
      />
      {isGlobal && (
        <ListFilterCheckbox
          label={accessText.auditHideSignIns}
          checked={filter.hideSignIns ?? false}
          onChange={(hideSignIns) => onChange({ ...filter, hideSignIns })}
        />
      )}
    </ListFilterBar>
  );
}
