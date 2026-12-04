import { useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import type { Model, ModelAliasProtection, ModelAliasProtectionRole } from '@mmt/contracts';
import { registryApi } from '../api/registry';
import { useAliasSuggestions } from '../hooks/useAliasSuggestions';
import { useAuth } from '../hooks/useAuth';
import { useProject } from '../hooks/useProject';
import { useQuery } from '../hooks/useQuery';
import { canManageAliasProtections } from '../lib/permissions';
import { formatDate } from '../lib/format';
import { getFieldValue } from '../lib/formValues';
import { ConfirmDialog } from './ConfirmDialog';
import { ResponsiveTable } from './ResponsiveTable';
import { Resource } from './Feedback';
import { FormDialog } from './FormDialog';
import { useLocale } from '../i18n/useLocale';
import { aliasProtectionRoleLabels, promotionTextTemplates } from '../i18n/promotion';
import { text } from '../i18n/catalog';

// 範囲の選択欄では、この値でProject全体の保護（modelIdがnull）を表す。
const PROJECT_SCOPE = '';

/** Modelsの画面の「保護alias」タブ。どのaliasをだれが手で変えてよいかを決める。 */
export function AliasProtectionSettings({ models }: { models: Model[] }) {
  useLocale();
  const { project } = useProject();
  const { user } = useAuth();
  const canManage = canManageAliasProtections(project.role, user.isAdmin);
  const protections = useQuery({ key: `${project.id}:alias-protections`, load: (signal) =>
    registryApi.aliasProtections(project.id, null, signal),
  });
  const [editing, setEditing] = useState<ModelAliasProtection | 'new' | null>(null);
  // どのモデルのaliasも候補に出す。範囲は同じフォームで選び、名前はモデルごとに保護する。
  const aliases = useAliasSuggestions({ projectId: project.id, models, modelId: null });
  const [removing, setRemoving] = useState<ModelAliasProtection | null>(null);
  const scopeLabel = (modelId: string | null) =>
    modelId === null
      ? text.aliasProtectionScopeProject
      : (models.find((model) => model.id === modelId)?.name ?? modelId);
  return (
    <section className="automation-panel">
      <div className="section-heading">
        <h2>{text.aliasProtections}</h2>
        {/* ほかのタブと同じく、作成と再読み込みはこの見出しに置く（ページの見出しには出さない）。 */}
        <div>
          {canManage && (
            <button className="button primary small" onClick={() => setEditing('new')}>
              <Plus size={15} />
              {text.aliasProtectionAdd}
            </button>
          )}
          <button className="icon-button" aria-label={text.refresh} onClick={protections.reload}>
            <RefreshCw size={17} />
          </button>
        </div>
      </div>
      <p className="muted">{text.aliasProtectionsHint}</p>
      {!canManage && <p className="muted">{text.aliasProtectionsAdminOnly}</p>}
      <Resource query={protections}>
        {(items) => (
          <ResponsiveTable
            rows={items}
            rowKey={(protection) => protection.id}
            empty={text.aliasProtectionsEmpty}
            columns={[
              {
                key: 'alias',
                priority: 'primary',
                header: text.alias,
                className: 'mono',
                render: (protection) => protection.alias,
              },
              {
                key: 'scope',
                priority: 'primary',
                header: text.aliasProtectionScope,
                render: (protection) => scopeLabel(protection.modelId),
              },
              {
                key: 'requiredRole',
                priority: 'secondary',
                header: text.aliasProtectionRequiredRole,
                render: (protection) => aliasProtectionRoleLabels[protection.requiredRole],
              },
              {
                key: 'requirePassedEvaluation',
                priority: 'secondary',
                header: text.aliasProtectionRequirePassedEvaluationColumn,
                render: (protection) =>
                  protection.requirePassedEvaluation
                    ? text.aliasProtectionRequired
                    : text.aliasProtectionNotRequired,
              },
              {
                key: 'updatedAt',
                priority: 'secondary',
                header: text.aliasProtectionUpdatedAt,
                render: (protection) => formatDate(protection.updatedAt),
              },
              ...(canManage
                ? [
                    {
                      key: 'actions',
                      priority: 'secondary' as const,
                      header: text.details,
                      render: (protection: ModelAliasProtection) => (
                        <div className="access-actions">
                          <button className="button small" onClick={() => setEditing(protection)}>
                            {text.edit}
                          </button>
                          <button
                            className="button small danger"
                            onClick={() => setRemoving(protection)}
                          >
                            {text.aliasProtectionRemove}
                          </button>
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Resource>
      {editing && (
        <FormDialog
          title={editing === 'new' ? text.aliasProtectionAdd : text.aliasProtectionEdit}
          submitLabel={editing === 'new' ? text.add : text.save}
          onClose={() => setEditing(null)}
          fields={[
            {
              name: 'scope',
              label: text.aliasProtectionScope,
              type: 'select',
              defaultValue: PROJECT_SCOPE,
              options: [
                { value: PROJECT_SCOPE, label: text.aliasProtectionScopeProject },
                ...models.map((model) => ({ value: model.id, label: model.name })),
              ],
              visible: () => editing === 'new',
            },
            {
              name: 'alias',
              label: text.alias,
              required: true,
              defaultValue: editing === 'new' ? '' : editing.alias,
              readOnly: editing !== 'new',
              suggest: aliases.suggest,
              offerSuggestionsWhenEmpty: true,
              suggestionsRefreshKey: aliases.refreshKey,
            },
            {
              name: 'requiredRole',
              label: text.aliasProtectionRequiredRole,
              type: 'select',
              defaultValue: editing === 'new' ? 'admin' : editing.requiredRole,
              options: (['admin', 'editor'] as const).map((role) => ({
                value: role,
                label: aliasProtectionRoleLabels[role],
              })),
            },
            {
              name: 'requirePassedEvaluation',
              label: text.aliasProtectionRequirePassedEvaluation,
              type: 'checkbox',
              defaultValue: String(editing !== 'new' && editing.requirePassedEvaluation),
            },
          ]}
          onSubmit={(values) =>
            registryApi.setAliasProtection(project.id, {
              alias: editing === 'new' ? getFieldValue(values, 'alias').trim() : editing.alias,
              modelId: editing === 'new' ? getFieldValue(values, 'scope') || null : editing.modelId,
              requiredRole: getFieldValue(values, 'requiredRole') as ModelAliasProtectionRole,
              requirePassedEvaluation: getFieldValue(values, 'requirePassedEvaluation') === 'true',
            })
          }
          onSaved={() => {
            setEditing(null);
            protections.reload();
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={text.aliasProtectionRemove}
          message={promotionTextTemplates.removeAliasProtectionConfirm(
            removing.alias,
            scopeLabel(removing.modelId),
          )}
          confirmLabel={text.aliasProtectionRemove}
          destructive
          onConfirm={() =>
            registryApi.removeAliasProtection(project.id, {
              alias: removing.alias,
              modelId: removing.modelId,
            })
          }
          onConfirmed={() => {
            setRemoving(null);
            protections.reload();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}
