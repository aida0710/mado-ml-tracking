import type { ProjectRole, ServiceAccount, ServiceAccountCreate } from '@mmt/contracts';
import { FormDialog } from '../components/FormDialog';
import { getFieldValue } from '../lib/formValues';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

const PROJECT_ROLES: ProjectRole[] = ['viewer', 'editor', 'admin'];

/**
 * Service Accountを作る。または既存のものの説明とRoleを変える。
 * 名前はtokenの一覧でアカウントを見分けるものなので、作ったあとは変えられない。
 */
export function ServiceAccountDialog({
  serviceAccount,
  onSave,
  onSaved,
  onClose,
}: {
  serviceAccount?: ServiceAccount;
  onSave: (account: ServiceAccountCreate) => Promise<unknown>;
  onSaved: () => void;
  onClose: () => void;
}) {
  useLocale();
  return (
    <FormDialog
      title={serviceAccount ? text.editServiceAccount : text.newServiceAccount}
      submitLabel={serviceAccount ? text.save : text.create}
      onClose={onClose}
      fields={[
        {
          name: 'name',
          label: text.name,
          required: true,
          maxLength: 200,
          defaultValue: serviceAccount?.name ?? '',
          readOnly: !!serviceAccount,
        },
        {
          name: 'description',
          label: text.description,
          type: 'textarea',
          maxLength: 2000,
          defaultValue: serviceAccount?.description ?? '',
        },
        {
          name: 'role',
          label: text.role,
          type: 'select',
          defaultValue: serviceAccount?.role ?? 'editor',
          options: PROJECT_ROLES.map((role) => ({ value: role, label: text[role] })),
          hint: text.serviceAccountRoleHint,
        },
      ]}
      onSubmit={(values) =>
        onSave({
          name: getFieldValue(values, 'name'),
          description: getFieldValue(values, 'description'),
          role: getFieldValue(values, 'role') as ProjectRole,
        })
      }
      onSaved={onSaved}
    />
  );
}
