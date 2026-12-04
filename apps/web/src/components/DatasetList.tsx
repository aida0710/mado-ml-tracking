import type { Dataset } from '@mmt/contracts';
import { ResponsiveTable } from './ResponsiveTable';
import { DatasetVersionName } from './DatasetVersionName';
import type { RunNames } from '../lib/datasetVersionLabel';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * Datasetsの画面の左の一覧。アーカイブしたデータセットは、選んだときだけ一覧に出す。1件も無い
 * Projectでは、絞るものが無いので絞り込みを出さず、空の案内（作れる人には作り方）だけを出す。
 */
export function DatasetList({
  datasets,
  selectedId,
  includeArchived,
  canEdit,
  runNames,
  onIncludeArchivedChange,
  onSelect,
}: {
  datasets: Dataset[];
  selectedId: string | undefined;
  includeArchived: boolean;
  canEdit: boolean;
  /** 最新のバージョンが`run-<Run id>`のとき、そのRunの名前で呼ぶ。 */
  runNames: RunNames;
  onIncludeArchivedChange: (includeArchived: boolean) => void;
  onSelect: (datasetId: string) => void;
}) {
  useLocale();
  const isEmpty = datasets.length === 0;
  return (
    <>
      {!isEmpty && (
        <label className="checkbox-field dataset-archived-filter">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => onIncludeArchivedChange(event.target.checked)}
          />
          {text.datasetIncludeArchived}
        </label>
      )}
      <ResponsiveTable
        // リンクから開いたアーカイブ済みのデータセットは、表示している間は一覧に残す。
        rows={datasets.filter((dataset) => includeArchived || !dataset.archivedAt || dataset.id === selectedId)}
        rowKey={(dataset) => dataset.id}
        selectedKey={selectedId}
        empty={isEmpty ? (canEdit ? text.datasetsEmptyCanRegister : text.datasetsEmpty) : text.datasetsOnlyArchived}
        columns={[
          {
            key: 'name',
            header: text.name,
            priority: 'primary',
            render: (dataset) => (
              <span className="dataset-name-cell">
                <button className="link-button" onClick={() => onSelect(dataset.id)}>
                  {dataset.name}
                </button>
                {dataset.archivedAt && <span className="status-badge status-accent">{text.datasetArchived}</span>}
              </span>
            ),
          },
          { key: 'namespace', header: text.namespace, priority: 'secondary', render: (dataset) => dataset.namespace },
          {
            key: 'version',
            header: text.latestVersion,
            priority: 'primary',
            render: (dataset) =>
              dataset.latestVersion ? <DatasetVersionName name={dataset.latestVersion} runNames={runNames} /> : '—',
            className: 'break-word',
          },
        ]}
      />
    </>
  );
}
