import type { Dataset } from '@mmt/contracts';
import { ResponsiveTable } from './ResponsiveTable';
import { ListFilterBar, ListFilterCheckbox, ListFilterSearch } from './ListFilters';
import { ListWindowFooter } from './ListWindowFooter';
import { useListWindow } from '../hooks/useListWindow';
import { LIST_SEARCH_MIN_ITEMS } from '../lib/listWindow';
import { DatasetVersionName } from './DatasetVersionName';
import type { RunNames } from '../lib/datasetVersionLabel';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * Datasetsの画面の左の一覧。アーカイブしたデータセットは、選んだときだけ一覧に出す。1件も無い
 * Projectでは、絞るものが無いので絞り込みを出さず、空の案内（作れる人には作り方）だけを出す。
 * 多いProjectでは名前とnamespaceで探せる欄を出し、決めた件数ずつ並べる。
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
  // リンクから開いたアーカイブ済みのデータセットは、表示している間は一覧に残す。
  const listed = datasets.filter(
    (dataset) => includeArchived || !dataset.archivedAt || dataset.id === selectedId,
  );
  const listWindow = useListWindow({
    items: listed,
    keyOf: (dataset) => dataset.id,
    fieldsOf: (dataset) => [dataset.name, dataset.namespace],
    pinnedKey: selectedId,
  });
  return (
    <>
      {!isEmpty && (
        <ListFilterBar label={text.datasetFilters} className="registry-list-filters">
          {datasets.length > LIST_SEARCH_MIN_ITEMS && (
            <ListFilterSearch
              label={text.datasetSearch}
              value={listWindow.search}
              onChange={listWindow.setSearch}
            />
          )}
          <ListFilterCheckbox
            label={text.datasetIncludeArchived}
            checked={includeArchived}
            onChange={onIncludeArchivedChange}
          />
        </ListFilterBar>
      )}
      <ResponsiveTable
        rows={listWindow.shown}
        rowKey={(dataset) => dataset.id}
        selectedKey={selectedId}
        empty={
          isEmpty
            ? canEdit
              ? text.datasetsEmptyCanRegister
              : text.datasetsEmpty
            : listed.length === 0
              ? text.datasetsOnlyArchived
              : text.noResults
        }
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
      <ListWindowFooter
        shownCount={listWindow.shown.length}
        matchedCount={listWindow.matchedCount}
        onShowMore={listWindow.showMore}
      />
    </>
  );
}
