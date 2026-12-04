import type { ReactNode } from 'react';
import type { DataCatalogReference, Dataset, DatasetVersion } from '@mmt/contracts';
import { Link } from 'react-router-dom';
import { useRun } from '../hooks/useRun';
import { DetailsList, JsonDetails } from './JsonDetails';
import { CopyableValue } from './CopyableValue';
import { CopyButton } from './CopyButton';
import { StorageUri } from './StorageUri';
import { DatasetFiles } from './DatasetFiles';
import { DatasetReferenceFiles } from './DatasetReferenceFiles';
import { DatasetVersionParentLinks } from './DatasetVersionParentLinks';
import { DatasetVersionParentsPanel } from './DatasetVersionParentsPanel';
import { DatasetVersionUsage } from './DatasetVersionUsage';
import { DatasetVersionDistributions } from './distributions/DatasetVersionDistributions';
import { displayDatasetVersionName, type RunNames } from '../lib/datasetVersionLabel';
import { formatBytes, shortRunId } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * 選んだデータセットのバージョンの詳細。見出しにバージョン名と削除を置き、表で縮めたURIとdigestを
 * ここで全体とコピーのボタン付きで見せる。
 */
export function DatasetVersionDetail({
  version,
  versions,
  datasets,
  runNames,
  dataCatalog,
  canEdit,
  onDelete,
  onEditStorageConnection,
  onParentsSaved,
}: {
  version: DatasetVersion;
  /** 同じデータセットの読み込み済みのバージョン。親の名前と分布の比較に使う。 */
  versions: DatasetVersion[];
  datasets: Dataset[];
  runNames: RunNames;
  dataCatalog: DataCatalogReference;
  canEdit: boolean;
  onDelete: () => void;
  onEditStorageConnection: () => void;
  onParentsSaved: () => void;
}) {
  useLocale();
  return (
    <section className="version-detail" aria-labelledby={`dataset-version-${version.id}`}>
      <div className="section-heading">
        <div>
          <span className="version-detail-kind">{text.version}</span>
          <h3 id={`dataset-version-${version.id}`} title={version.version}>
            {displayDatasetVersionName(version.version, runNames)}
          </h3>
        </div>
        {canEdit && (
          <button className="button small danger" onClick={onDelete}>
            {text.datasetVersionDelete}
          </button>
        )}
      </div>
      <DetailsList
        entries={[
          [
            text.uri,
            <span className="dataset-version-uri">
              <StorageUri
                uri={version.uri}
                storageConnectionId={version.dataCatalogStorageConnectionId}
                dataCatalog={dataCatalog}
                onEditStorageConnection={canEdit ? onEditStorageConnection : undefined}
              />
              <CopyButton value={version.uri} />
            </span>,
          ],
          [text.digest, <CopyableValue value={version.digest} />],
          [
            text.parents,
            version.parentDatasetVersionIds.length > 0 ? (
              <DatasetVersionParentLinks
                version={version}
                loadedVersions={versions}
                datasets={datasets}
                runNames={runNames}
              />
            ) : null,
          ],
          ...(version.contentKind === 'artifacts' ? artifactContentEntries(version) : []),
          [
            text.sourceRun,
            version.sourceRunId ? <SourceRunLink projectId={version.projectId} runId={version.sourceRunId} /> : null,
          ],
        ]}
      />
      <DatasetVersionParentsPanel
        key={`parents-${version.id}`}
        version={version}
        canEdit={canEdit}
        onSaved={onParentsSaved}
      />
      <DatasetVersionUsage version={version} runNames={runNames} />
      <DatasetVersionDistributions
        key={`distributions-${version.id}`}
        version={version}
        versions={versions}
        runNames={runNames}
        canEdit={canEdit}
      />
      <h3>{text.datasetFiles}</h3>
      {version.contentKind === 'artifacts' ? (
        <DatasetFiles key={`files-${version.id}`} version={version} />
      ) : version.fileCount !== null ? (
        <DatasetReferenceFiles key={`files-${version.id}`} version={version} />
      ) : (
        <p className="muted">{text.datasetFilesReferenceOnly}</p>
      )}
      <h3>{text.schema}</h3>
      <JsonDetails value={version.schema} />
      <h3>{text.metadata}</h3>
      <JsonDetails value={version.metadata} />
      {version.externalRef && (
        <>
          <h3>{text.externalReference}</h3>
          <JsonDetails value={version.externalRef} />
        </>
      )}
    </section>
  );
}

function SourceRunLink({ projectId, runId }: { projectId: string; runId: string }) {
  useLocale();
  const run = useRun(projectId, runId);
  return <Link to={`/projects/${projectId}/runs/${runId}`}>{run.value?.name ?? shortRunId(runId)}</Link>;
}

function artifactContentEntries(version: DatasetVersion): Array<[string, ReactNode]> {
  return [
    [text.datasetFileCount, version.fileCount],
    [text.datasetTotalSize, formatBytes(version.totalSize ?? 0)],
  ];
}
