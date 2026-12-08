import type { DatasetVersion } from '@mmt/contracts';
import { useDatasetReferenceFiles } from '../hooks/useDatasetReferenceFiles';
import { formatBytes } from '../lib/format';
import { ResponsiveTable } from './ResponsiveTable';
import { ErrorNotice } from './Feedback';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * 'reference'のバージョンが持つ、ほかの場所に置いたファイルの一覧。中身は読まないので、置き場所を出す。
 * 数だけを記録したバージョンは一覧を持たないので、読んで空なら、一覧が無いことだけを伝える。
 */
export function DatasetReferenceFiles({ version }: { version: DatasetVersion }) {
  useLocale();
  const files = useDatasetReferenceFiles({
    projectId: version.projectId,
    datasetId: version.datasetId,
    versionId: version.id,
  });
  if (!files.loading && !files.error && files.items.length === 0)
    return <p className="muted">{text.datasetFilesReferenceOnly}</p>;
  return (
    <>
      <p className="muted">{text.datasetReferenceFilesHint}</p>
      <ResponsiveTable
        rows={files.items}
        rowKey={(file) => file.path}
        empty={files.loading ? text.loading : text.datasetFilesReferenceOnly}
        columns={[
          { key: 'path', priority: 'primary', header: text.datasetReferenceFilePath, className: 'mono break-word', render: (file) => file.path },
          { key: 'size', priority: 'primary', header: text.size, render: (file) => formatBytes(file.size) },
          {
            key: 'uri',
            priority: 'secondary',
            header: text.datasetReferenceFileLocation,
            className: 'mono break-word',
            render: (file) => file.uri ?? '—',
          },
        ]}
      />
      <ErrorNotice message={files.error} retry={files.reload} />
      {files.hasMore && (
        <div className="section-actions">
          <button className="button small" disabled={files.loading} onClick={files.loadMore}>
            {text.datasetReferenceFilesLoadMore}
          </button>
        </div>
      )}
    </>
  );
}
