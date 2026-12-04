import type { ModelAutomationRule } from '@mmt/contracts';
import type { AutomationExecutionFilter } from '../api/automation';
import type { ExecutionCatalog } from '../types/executionCatalog';
import { buildCatalogOptions } from '../lib/catalogOptions';
import { ListFilterBar, ListFilterSelect } from './ListFilters';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { automationText } from '../i18n/automation';

/** 自動実行の履歴を、1つのルールと1つのモデルバージョンの一方または両方で絞り込む。 */
export function AutomationHistoryFilters({
  filter,
  rules,
  catalog,
  onChange,
}: {
  filter: AutomationExecutionFilter;
  rules: readonly ModelAutomationRule[];
  catalog?: ExecutionCatalog;
  onChange: (filter: AutomationExecutionFilter) => void;
}) {
  useLocale();
  const versionOptions = catalog ? buildCatalogOptions(catalog).models : [];
  return (
    <ListFilterBar label={automationText.historyFilters}>
      <ListFilterSelect
        label={text.automationRule}
        value={filter.ruleId ?? ''}
        options={[
          { value: '', label: automationText.historyAllRules },
          ...rules.map((rule) => ({ value: rule.id, label: rule.name })),
        ]}
        onChange={(ruleId) => onChange({ ...filter, ruleId: ruleId || undefined })}
      />
      <ListFilterSelect
        label={text.version}
        value={filter.modelVersionId ?? ''}
        options={[
          { value: '', label: automationText.historyAllVersions },
          ...versionOptions.map((option) => ({ value: option.value, label: option.label })),
        ]}
        onChange={(modelVersionId) => onChange({ ...filter, modelVersionId: modelVersionId || undefined })}
      />
    </ListFilterBar>
  );
}
