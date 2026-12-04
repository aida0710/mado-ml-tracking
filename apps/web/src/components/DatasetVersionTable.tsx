import { useRef } from 'react';
import type { DatasetVersion } from '@mmt/contracts';
import { ResponsiveTable } from './ResponsiveTable';
import { DatasetVersionName } from './DatasetVersionName';
import type { RunNames } from '../lib/datasetVersionLabel';
import { useDatasetVersionRowInView } from '../hooks/useDatasetVersionRowInView';
import { shortenDatasetDigest, shortenDatasetUri } from '../lib/datasetVersionShortText';
import { formatBytes } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';

/**
 * データセットのバージョンの表。URIとdigestは見分けられる長さに縮め、全体はtitle属性と、選んだ
 * バージョンの詳細（コピーのボタン付き）で見せる。
 */
export function DatasetVersionTable({
  versions,
  selectedVersionId,
  runNames,
  onSelect,
}: {
  versions: DatasetVersion[];
  selectedVersionId: string | undefined;
  runNames: RunNames;
  onSelect: (versionId: string) => void;
}) {
  useLocale();
  const tableRef = useRef<HTMLDivElement>(null);
  useDatasetVersionRowInView(tableRef, selectedVersionId);
  return (
    <div className="dataset-version-table" ref={tableRef}>
      <ResponsiveTable
        rows={versions}
        rowKey={(version) => version.id}
        selectedKey={selectedVersionId}
        onRowClick={(version) => onSelect(version.id)}
        columns={[
          {
            key: 'version',
            header: text.version,
            priority: 'primary',
            render: (version) => (
              <button className="link-button" onClick={() => onSelect(version.id)}>
                <DatasetVersionName name={version.version} runNames={runNames} />
              </button>
            ),
          },
          {
            key: 'content',
            header: text.datasetContentKind,
            priority: 'primary',
            render: (version) => contentSummary(version),
          },
          {
            key: 'uri',
            header: text.uri,
            priority: 'secondary',
            render: (version) => (
              <span className="mono" title={version.uri}>
                {shortenDatasetUri(version.uri)}
              </span>
            ),
          },
          {
            key: 'digest',
            header: text.digest,
            priority: 'secondary',
            render: (version) => (
              <span className="mono" title={version.digest}>
                {shortenDatasetDigest(version.digest)}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}

function contentSummary(version: DatasetVersion): string {
  if (version.contentKind === 'artifacts')
    return textTemplates.datasetContentArtifacts(version.fileCount ?? 0, formatBytes(version.totalSize ?? 0));
  if (version.fileCount !== null)
    return textTemplates.datasetContentReferenceFiles(version.fileCount, formatBytes(version.totalSize ?? 0));
  return text.datasetContentReference;
}
