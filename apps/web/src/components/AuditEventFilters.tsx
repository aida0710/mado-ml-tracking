import type { AuditEvent } from '@mmt/contracts';
import type { AuditEventFilter } from '../api/audit';
import { ListFilterBar, ListFilterCheckbox, ListFilterSelect } from './ListFilters';
import { useLocale } from '../i18n/useLocale';
import { accessText } from '../i18n/access';

const OUTCOMES: AuditEvent['outcome'][] = ['success', 'denied', 'failure'];
const outcomeLabels: Record<AuditEvent['outcome'], string> = {
  get success() { return accessText.auditOutcomeSuccess; },
  get denied() { return accessText.auditOutcomeDenied; },
  get failure() { return accessText.auditOutcomeFailure; },
};

/**
 * 監査ログを結果で絞り込む（拒否をすぐ見つけるため）。全体のログでは、大半を占めるログインの記録の
 * 表示と非表示も切り替える。
 */
export function AuditEventFilters({
  filter,
  onChange,
  offersSignIns,
}: {
  filter: AuditEventFilter;
  onChange: (filter: AuditEventFilter) => void;
  /** ログインはどのProjectにも属さないので、隠す対象があるのは全体のログだけ。 */
  offersSignIns: boolean;
}) {
  useLocale();
  return (
    <ListFilterBar label={accessText.auditFilters}>
      <ListFilterSelect<AuditEvent['outcome']>
        label={accessText.auditOutcome}
        value={filter.outcome ?? ''}
        options={[
          { value: '', label: accessText.auditOutcomeAll },
          ...OUTCOMES.map((outcome) => ({ value: outcome, label: outcomeLabels[outcome] })),
        ]}
        onChange={(outcome) => onChange({ ...filter, outcome: outcome || undefined })}
      />
      {offersSignIns && (
        <ListFilterCheckbox
          label={accessText.auditHideSignIns}
          checked={filter.hideSignIns ?? false}
          onChange={(hideSignIns) => onChange({ ...filter, hideSignIns })}
        />
      )}
    </ListFilterBar>
  );
}
