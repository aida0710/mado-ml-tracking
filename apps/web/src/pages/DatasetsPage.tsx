import { useState } from 'react';
import type { Dataset, DatasetVersion } from '@mmt/contracts';
import { Plus, RefreshCw } from 'lucide-react';
import { dataCatalogStorageApi } from '../api/dataCatalogStorage';
import { registryApi } from '../api/registry';
import { useProject } from '../hooks/useProject';
import { useRegistry } from '../hooks/useRegistry';
import { useDatasetVersionRunNames } from '../hooks/useDatasetVersionRunNames';
import { PageHeader } from '../components/PageHeader';
import { RegistryLayout } from '../components/RegistryLayout';
import { ErrorNotice, Resource } from '../components/Feedback';
import { FormDialog } from '../components/FormDialog';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DatasetVersionDialog, type DatasetVersionSource } from '../dialogs/DatasetVersionDialog';
import { DatasetActionsMenu } from '../components/DatasetActionsMenu';
import { DatasetList } from '../components/DatasetList';
import { DatasetVersionCreateMenu } from '../components/DatasetVersionCreateMenu';
import { DatasetVersionDetail } from '../components/DatasetVersionDetail';
import { DatasetVersionTable } from '../components/DatasetVersionTable';
import { displayDatasetVersionName } from '../lib/datasetVersionLabel';
import { getFieldValue } from '../lib/formValues';
import { StorageConnectionDialog } from '../dialogs/StorageConnectionDialog';
import { DatasetVersionStatisticsDialog } from '../dialogs/DatasetVersionStatisticsDialog';
import { useDataCatalogReference } from '../hooks/useDataCatalogReference';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

export function DatasetsPage() {
  useLocale();
  const { project, canEdit } = useProject();
  const [dialog, setDialog] = useState<'dataset' | DatasetVersionSource | null>(null);
  const [versionToDelete, setVersionToDelete] = useState<DatasetVersion | null>(null);
  const [storageConnectionEdit, setStorageConnectionEdit] = useState<DatasetVersion | null>(null);
  const [statisticsEdit, setStatisticsEdit] = useState<DatasetVersion | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  // 直前のアーカイブ・アーカイブ解除の結果。そのデータセットを開いている間だけ見せる。
  const [archiveChange, setArchiveChange] = useState<Dataset | null>(null);
  const registry = useRegistry(`${project.id}:datasets`, {
    // アーカイブしたデータセットを最後に並べ、既定で開くものが使用中のものになるようにする。
    list: async (signal) =>
      (await registryApi.datasets(project.id, signal)).sort(
        (left, right) => Number(left.archivedAt !== null) - Number(right.archivedAt !== null),
      ),
    versions: (id, signal) => registryApi.datasetVersions(project.id, id, signal),
    parentId: (version) => version.datasetId,
  });
  const { reference: dataCatalog } = useDataCatalogReference(project.id);
  const runNames = useDatasetVersionRunNames(project.id, [
    ...(registry.list.value ?? []).flatMap((dataset) => dataset.latestVersion ?? []),
    ...(registry.versions.value ?? []).map((version) => version.version),
  ]);
  return (
    <section className="page datasets-page">
      <PageHeader
        title={text.datasets}
        eyebrow={project.name}
        actions={
          <>
            {canEdit && (
              <button className="button primary" onClick={() => setDialog('dataset')}>
                <Plus size={15} />
                {text.newDataset}
              </button>
            )}
            <button className="icon-button" aria-label={text.refresh} onClick={registry.reload}>
              <RefreshCw size={17} />
            </button>
          </>
        }
      />
      <Resource query={registry.list}>
        {(items) => (
          <RegistryLayout
            isDetailOpen={registry.isItemRequested}
            backLabel={textTemplates.backToList(text.datasets)}
            onBack={registry.closeItem}
            list={
              <DatasetList
                datasets={items}
                selectedId={registry.selected?.id}
                includeArchived={includeArchived}
                canEdit={canEdit}
                runNames={runNames}
                onIncludeArchivedChange={setIncludeArchived}
                onSelect={registry.selectItem}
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
                  <h2>
                    {registry.selected.name}
                    {registry.selected.archivedAt && (
                      <span className="status-badge status-accent">{text.datasetArchived}</span>
                    )}
                  </h2>
                  {canEdit && (
                    <div className="section-heading-actions">
                      <DatasetVersionCreateMenu onChoose={setDialog} />
                      <DatasetActionsMenu
                        dataset={registry.selected}
                        onChanged={(updated) => {
                          if ((updated.archivedAt === null) !== (registry.selected?.archivedAt === null))
                            setArchiveChange(updated);
                          registry.reload();
                        }}
                      />
                    </div>
                  )}
                </div>
                {archiveChange?.id === registry.selected.id && (
                  <p className="notice" role="status" data-testid="dataset-archive-change">
                    {archiveChange.archivedAt
                      ? textTemplates.datasetArchivedDone(archiveChange.name)
                      : textTemplates.datasetUnarchivedDone(archiveChange.name)}
                  </p>
                )}
                <DatasetSummary dataset={registry.selected} />
                <Resource query={registry.versions}>
                  {(versions) => (
                    <>
                      {versions.length === 0 && (
                        <p className="muted" data-testid="dataset-no-versions">
                          {canEdit ? text.datasetNoVersionsEditor : text.datasetNoVersions}
                        </p>
                      )}
                      {versions.length > 0 && (
                        <DatasetVersionTable
                          versions={versions}
                          selectedVersionId={registry.selectedVersion?.id}
                          runNames={runNames}
                          onSelect={registry.selectVersion}
                        />
                      )}
                      {registry.selectedVersion && (
                        <DatasetVersionDetail
                          key={registry.selectedVersion.id}
                          version={registry.selectedVersion}
                          versions={versions}
                          datasets={items}
                          runNames={runNames}
                          dataCatalog={dataCatalog}
                          canEdit={canEdit}
                          onDelete={() => setVersionToDelete(registry.selectedVersion ?? null)}
                          onEditStorageConnection={() => setStorageConnectionEdit(registry.selectedVersion ?? null)}
                          onEditStatistics={() => setStatisticsEdit(registry.selectedVersion ?? null)}
                          onParentsSaved={registry.reload}
                        />
                      )}
                    </>
                  )}
                </Resource>
              </>
            ) : null}
          </RegistryLayout>
        )}
      </Resource>
      {dialog === 'dataset' && (
        <FormDialog
          title={text.newDataset}
          submitLabel={text.register}
          onClose={() => setDialog(null)}
          fields={[
            { name: 'name', label: text.name, required: true },
            { name: 'namespace', label: text.namespace },
            { name: 'description', label: text.description, type: 'textarea' },
          ]}
          onSubmit={(values) =>
            registryApi.createDataset(project.id, {
              name: getFieldValue(values, 'name'),
              namespace: getFieldValue(values, 'namespace'),
              description: getFieldValue(values, 'description'),
            })
          }
          onSaved={(dataset) => {
            setDialog(null);
            registry.reload();
            registry.selectItem(dataset.id);
          }}
        />
      )}
      {storageConnectionEdit && (
        <StorageConnectionDialog
          dataCatalog={dataCatalog}
          storageConnectionId={storageConnectionEdit.dataCatalogStorageConnectionId}
          save={(storageConnectionId) =>
            dataCatalogStorageApi.setDatasetVersionStorageConnection(
              {
                projectId: project.id,
                parentId: storageConnectionEdit.datasetId,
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
      {statisticsEdit && (
        <DatasetVersionStatisticsDialog
          version={statisticsEdit}
          onClose={() => setStatisticsEdit(null)}
          onSaved={() => {
            setStatisticsEdit(null);
            registry.reload();
          }}
        />
      )}
      {versionToDelete && (
        <ConfirmDialog
          title={text.datasetVersionDeleteTitle}
          message={textTemplates.datasetVersionDeleteMessage(displayDatasetVersionName(versionToDelete.version, runNames))}
          confirmLabel={text.datasetVersionDeleteConfirm}
          destructive
          onConfirm={() =>
            registryApi.deleteDatasetVersion(project.id, {
              datasetId: versionToDelete.datasetId,
              versionId: versionToDelete.id,
            })
          }
          onConfirmed={() => {
            setVersionToDelete(null);
            registry.reload();
            registry.selectItem(versionToDelete.datasetId);
          }}
          onClose={() => setVersionToDelete(null)}
        />
      )}
      {(dialog === 'reference' || dialog === 'folder') && registry.selected && (
        <DatasetVersionDialog
          dataset={registry.selected}
          source={dialog}
          onClose={() => setDialog(null)}
          onSaved={(version) => {
            setDialog(null);
            registry.reload();
            registry.selectVersion(version.id);
          }}
        />
      )}
    </section>
  );
}

/** データセットの名前の下に出す。一覧には出ないNamespaceと説明。 */
function DatasetSummary({ dataset }: { dataset: Dataset }) {
  useLocale();
  return (
    <div className="dataset-summary" data-testid="dataset-summary">
      {dataset.namespace && (
        <p className="mono muted">
          {text.namespace}: {dataset.namespace}
        </p>
      )}
      <p className={dataset.description ? 'dataset-description' : 'muted'}>
        {dataset.description || text.datasetNoDescription}
      </p>
      {dataset.archivedAt && <p className="notice">{text.datasetArchivedNotice}</p>}
    </div>
  );
}
