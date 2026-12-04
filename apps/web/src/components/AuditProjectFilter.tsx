import { useAdminProjects } from '../hooks/useAdminProjects';
import { ListFilterSelect } from './ListFilters';
import { useLocale } from '../i18n/useLocale';
import { accessText } from '../i18n/access';
import { auditLogText } from '../i18n/auditLog';

/** 全体の監査ログをProjectで絞る。全体管理者が見るProjectの一覧から選ぶ。 */
export function AuditProjectFilter({
  projectId,
  onChange,
}: {
  projectId: string;
  onChange: (projectId: string | undefined) => void;
}) {
  useLocale();
  const { projects } = useAdminProjects();
  return (
    <ListFilterSelect<string>
      label={accessText.auditProject}
      value={projectId}
      options={[
        { value: '', label: auditLogText.auditProjectAll },
        ...(projects.value ?? []).map((project) => ({ value: project.id, label: project.name })),
      ]}
      onChange={(value) => onChange(value || undefined)}
    />
  );
}
