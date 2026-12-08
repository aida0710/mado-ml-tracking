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
import { formatMediaDuration } from '../lib/mediaDuration';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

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
  onEditStatistics,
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
  onEditStatistics: () => void;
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
          <div className="section-heading-actions">
            <button className="button small" onClick={onEditStatistics}>
              {text.datasetStatisticsEdit}
            </button>
            <button className="button small danger" onClick={onDelete}>
              {text.datasetVersionDelete}
            </button>
          </div>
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
          ...statisticsEntries(version),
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
        // 数の分かる参照のバージョンには、一覧を持つものと、数だけを記録したものがある。
        // 数の分からないものは一覧を持たない（一覧を持つバージョンの数は一覧から決まる）。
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

/** 記録した数。分からない数は「—」にし、0と読み違えないようにする。 */
function statisticsEntries(version: DatasetVersion): Array<[string, ReactNode]> {
  return [
    [text.datasetFileCount, version.fileCount === null ? null : textTemplates.datasetFileCountValue(version.fileCount)],
    [text.datasetTotalSize, version.totalSize === null ? null : formatBytes(version.totalSize)],
    [
      text.datasetDuration,
      version.durationSeconds === null ? null : formatMediaDuration(version.durationSeconds),
    ],
  ];
}
