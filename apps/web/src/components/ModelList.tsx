import type { Model } from '@mmt/contracts';
import { ResponsiveTable } from './ResponsiveTable';
import { ListFilterBar, ListFilterSearch } from './ListFilters';
import { ListWindowFooter } from './ListWindowFooter';
import { useListWindow } from '../hooks/useListWindow';
import { LIST_SEARCH_MIN_ITEMS } from '../lib/listWindow';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { modelsText } from '../i18n/models';
import { formatList } from '../i18n/textJoining';

/**
 * Modelsの画面のモデルの一覧。多いProjectでは名前とFamilyで探せる欄を出し、決めた件数ずつ並べる。
 */
export function ModelList({
  models,
  selectedId,
  canEdit,
  onSelect,
}: {
  models: Model[];
  selectedId: string | undefined;
  canEdit: boolean;
  onSelect: (modelId: string) => void;
}) {
  useLocale();
  const listWindow = useListWindow({
    items: models,
    keyOf: (model) => model.id,
    fieldsOf: (model) => [model.name, model.family],
    pinnedKey: selectedId,
  });
  return (
    <>
      {models.length > LIST_SEARCH_MIN_ITEMS && (
        <ListFilterBar label={modelsText.modelFilters} className="registry-list-filters">
          <ListFilterSearch
            label={modelsText.modelSearch}
            value={listWindow.search}
            onChange={listWindow.setSearch}
          />
        </ListFilterBar>
      )}
      <ResponsiveTable
        rows={listWindow.shown}
        rowKey={(model) => model.id}
        selectedKey={selectedId}
        empty={
          models.length > 0
            ? text.noResults
            : canEdit
              ? modelsText.modelsEmptyCanRegister
              : modelsText.modelsEmpty
        }
        columns={[
          {
            key: 'name',
            priority: 'primary',
            header: text.name,
            render: (model) => (
              <button className="link-button" onClick={() => onSelect(model.id)}>
                {model.name}
              </button>
            ),
          },
          {
            key: 'family',
            priority: 'secondary',
            header: text.family,
            render: (model) => <span className="mono">{model.family}</span>,
          },
          {
            key: 'version',
            priority: 'primary',
            header: text.latestVersion,
            render: (model) => model.latestVersion ?? '—',
            className: 'mono',
          },
          {
            key: 'aliases',
            priority: 'secondary',
            header: text.alias,
            render: (model) => formatList(Object.keys(model.aliases)) || '—',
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
