import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import type { ModelVersion, ProjectRole } from '@mmt/contracts';
import type { ModelRegistryState } from '../types/modelRegistry';
import { ResponsiveTable } from './ResponsiveTable';
import { RegistryLayout } from './RegistryLayout';
import { Empty, ErrorNotice, Resource } from './Feedback';
import { DetailsList, JsonDetails } from './JsonDetails';
import { CodeVersionNameLink } from './CodeVersionNameLink';
import { ModelAliasHistory } from './ModelAliasHistory';
import { FamilyCodeVersions } from './FamilyCodeVersions';
import { ModelVersionArtifactLink } from './ModelVersionArtifactLink';
import { ModelVersionNameLink } from './ModelVersionNameLink';
import { ModelVersionsTable } from './ModelVersionsTable';
import type { ModelAliasHistoryState } from '../hooks/useModelAliasHistory';
import { useModelAliasProtections } from '../hooks/useModelAliasProtections';
import { modelVersionPath } from '../lib/modelVersionPath';
import {
  canRemoveAlias,
  effectiveAliasProtection,
  roleToRemoveAlias,
} from '../lib/promotionEvidence';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { promotionTextTemplates } from '../i18n/promotion';
import { evaluationTextTemplates } from '../i18n/evaluation';
import { modelsText } from '../i18n/models';
import { formatList } from '../i18n/textJoining';
import { lineageText } from '../i18n/lineage';
import { StorageUri } from './StorageUri';
import { StorageConnectionDialog } from '../dialogs/StorageConnectionDialog';
import { dataCatalogStorageApi } from '../api/dataCatalogStorage';
import { useDataCatalogReference } from '../hooks/useDataCatalogReference';
import { lineageFocusPath } from '../lib/lineageFocus';

export function ModelRegistryPanel({
  registry,
  projectId,
  projectRole,
  canEdit,
  aliasHistory,
  onCreateVersion,
  onAssignAlias,
  onRemoveAlias,
}: {
  registry: ModelRegistryState;
  projectId: string;
  projectRole: ProjectRole;
  canEdit: boolean;
  aliasHistory: ModelAliasHistoryState;
  onCreateVersion: () => void;
  onAssignAlias: () => void;
  onRemoveAlias: (assignment: { alias: string; version: string }) => void;
}) {
  useLocale();
  // パネルを開くたびに取り直し、保護aliasのタブで足した保護がここにも出るようにする。
  const { reference: dataCatalog } = useDataCatalogReference(projectId);
  const protections = useModelAliasProtections(projectId, registry.selected?.id ?? null);
  // 付け替えるバージョン。ダイアログは一覧の外に置く。一覧は読み直しや幅の変化で描き直される
  // ので、その中に状態を置くと開いたダイアログが閉じる。
  const [storageConnectionEdit, setStorageConnectionEdit] = useState<ModelVersion | null>(null);
  const protectionOf = (alias: string) =>
    registry.selected
      ? effectiveAliasProtection(protections.value ?? [], { modelId: registry.selected.id, alias })
      : null;
  const versionLabel = (versionId: string) =>
    registry.versions.value?.find((version) => version.id === versionId)?.version ?? versionId;
  return (
    <>
      <Resource query={registry.list}>
        {(items) => (
          <RegistryLayout
            selectedKey={registry.selected?.id}
            isListEmpty={items.length === 0}
            list={
              <ResponsiveTable
                rows={items}
                rowKey={(item) => item.id}
                selectedKey={registry.selected?.id}
                empty={canEdit ? modelsText.modelsEmptyCanRegister : modelsText.modelsEmpty}
                columns={[
                  {
                    key: 'name',
                    priority: 'primary',
                    header: text.name,
                    render: (item) => (
                      <button className="link-button" onClick={() => registry.selectItem(item.id)}>
                        {item.name}
                      </button>
                    ),
                  },
                  {
                    key: 'family',
                    priority: 'secondary',
                    header: text.family,
                    render: (item) => <span className="mono">{item.family}</span>,
                  },
                  {
                    key: 'version',
                    priority: 'primary',
                    header: text.latestVersion,
                    render: (item) => item.latestVersion ?? '—',
                    className: 'mono',
                  },
                  {
                    key: 'aliases',
                    priority: 'secondary',
                    header: text.alias,
                    render: (item) => formatList(Object.keys(item.aliases)) || '—',
                  },
                ]}
              />
            }
          >
            <ErrorNotice
              message={registry.lookup.error ?? registry.selectionError}
              retry={registry.lookup.reload}
            />
            {registry.selected ? (
              <>
                <div className="section-heading">
                  <h2>{registry.selected.name}</h2>
                  {canEdit && (
                    <div>
                      <button className="button small" onClick={onAssignAlias}>
                        {text.assignAlias}
                      </button>
                      <button className="button small" onClick={onCreateVersion}>
                        {text.newVersion}
                      </button>
                    </div>
                  )}
                </div>
                <p className="muted">{registry.selected.description}</p>
                <h3>{modelsText.aliasesHeading}</h3>
                <ResponsiveTable
                  rows={Object.entries(registry.selected.aliases)}
                  rowKey={([alias]) => alias}
                  empty={text.aliasesEmpty}
                  columns={[
                    {
                      key: 'alias',
                      priority: 'primary',
                      header: text.alias,
                      render: ([alias]) => {
                        const protection = protectionOf(alias);
                        return (
                          <>
                            <span className="mono">{alias}</span>
                            {protection && (
                              <span className="alias-protection">
                                <Lock size={12} aria-hidden="true" />
                                {promotionTextTemplates.protectedAliasLabel(protection.requiredRole)}
                              </span>
                            )}
                          </>
                        );
                      },
                    },
                    {
                      key: 'version',
                      priority: 'primary',
                      header: text.version,
                      className: 'mono',
                      render: ([, versionId]) => versionLabel(versionId),
                    },
                    ...(canEdit
                      ? [
                          {
                            key: 'actions',
                            priority: 'primary' as const,
                            // スクリーンリーダー向けの名前。下のボタンが自分の働きを示す。
                            header: <span className="sr-only">{text.actions}</span>,
                            render: ([alias, versionId]: [string, string]) => {
                              const protection = protectionOf(alias);
                              // APIの手動のalias操作の検査と同じ判定にし、403で終わる削除を
                              // だれにも出さないようにする。
                              if (protection && !canRemoveAlias(projectRole, protection))
                                return (
                                  <span className="muted">
                                    {promotionTextTemplates.aliasRemovalRoleMissing(
                                      roleToRemoveAlias(protection),
                                    )}
                                  </span>
                                );
                              return (
                                <button
                                  className="button small"
                                  onClick={() =>
                                    onRemoveAlias({ alias, version: versionLabel(versionId) })
                                  }
                                >
                                  {text.removeAlias}
                                </button>
                              );
                            },
                          },
                        ]
                      : []),
                  ]}
                />
                <Resource query={registry.versions}>
                  {(versions) => (
                    <>
                      <h3>{modelsText.versionsHeading}</h3>
                      <ModelVersionsTable
                        projectId={projectId}
                        versions={versions}
                        aliases={registry.selected!.aliases}
                        selectedVersionId={registry.selectedVersion?.id}
                      />
                      {registry.selectedVersion && (
                        <div className="version-detail">
                          {/* 一覧で選んだバージョンの詳細。どのバージョンかを見出しで示し、その画面と
                              Lineageへの移動を見出しの横にそろえる。 */}
                          <div className="section-heading">
                            <h3>{evaluationTextTemplates.versionLabel(registry.selectedVersion.version)}</h3>
                            <div>
                              <Link
                                className="button small"
                                to={modelVersionPath(projectId, {
                                  modelId: registry.selectedVersion.modelId,
                                  versionId: registry.selectedVersion.id,
                                })}
                              >
                                {text.modelVersionOpenPage}
                              </Link>
                              <Link
                                className="button small"
                                to={lineageFocusPath(projectId, registry.selectedVersion.id)}
                              >
                                {lineageText.lineageOpenModel}
                              </Link>
                            </div>
                          </div>
                          <DetailsList
                            entries={[
                              [
                                text.parents,
                                registry.selectedVersion.parentModelVersionIds.length
                                  ? registry.selectedVersion.parentModelVersionIds.map((id) => (
                                      <ModelVersionNameLink
                                        key={id}
                                        projectId={projectId}
                                        versionId={id}
                                      />
                                    ))
                                  : null,
                              ],
                              [
                                text.weightsUri,
                                registry.selectedVersion.weightsUri ? (
                                  <StorageUri
                                    uri={registry.selectedVersion.weightsUri}
                                    storageConnectionId={
                                      registry.selectedVersion.dataCatalogStorageConnectionId
                                    }
                                    dataCatalog={dataCatalog}
                                    onEditStorageConnection={
                                      canEdit
                                        ? () =>
                                            setStorageConnectionEdit(registry.selectedVersion ?? null)
                                        : undefined
                                    }
                                  />
                                ) : null,
                              ],
                              [
                                text.modelVersionWeightsArtifact,
                                <ModelVersionArtifactLink
                                  projectId={projectId}
                                  version={registry.selectedVersion}
                                />,
                              ],
                              [
                                text.defaultCode,
                                registry.selectedVersion.defaultCodeVersionId ? (
                                  <CodeVersionNameLink
                                    projectId={projectId}
                                    codeVersionId={registry.selectedVersion.defaultCodeVersionId}
                                  />
                                ) : null,
                              ],
                            ]}
                          />
                          <h4>{text.metadata}</h4>
                          <JsonDetails value={registry.selectedVersion.metadata} />
                        </div>
                      )}
                    </>
                  )}
                </Resource>
                <FamilyCodeVersions projectId={projectId} family={registry.selected.family} />
                <ModelAliasHistory history={aliasHistory} />
              </>
            ) : (
              <Empty>{text.selectItem}</Empty>
            )}
          </RegistryLayout>
        )}
      </Resource>
      {storageConnectionEdit && (
        <StorageConnectionDialog
          dataCatalog={dataCatalog}
          storageConnectionId={storageConnectionEdit.dataCatalogStorageConnectionId}
          save={(storageConnectionId) =>
            dataCatalogStorageApi.setModelVersionStorageConnection(
              {
                projectId,
                parentId: storageConnectionEdit.modelId,
                versionId: storageConnectionEdit.id,
              },
              storageConnectionId,
            )
          }
          onClose={() => setStorageConnectionEdit(null)}
          onSaved={() => {
            setStorageConnectionEdit(null);
            registry.reload();
          }}
        />
      )}
    </>
  );
}
