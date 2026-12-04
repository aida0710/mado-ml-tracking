import { useState } from 'react';
import { Search } from 'lucide-react';
import type { RunKind, RunStatus } from '@mmt/contracts';
import { narrowerThan } from '@mado/design-system/layout';
import { useMediaQuery } from '@mado/design-system/react';
import { ErrorNotice } from '../Feedback';
import { ListFilterBar, ListFilterFold, ListFilterSelect, type ListFilterOption } from '../ListFilters';
import {
  findRunFilterSyntaxError,
  metricRunSort,
  parseMetricRunSort,
  toRunSearchConditions,
} from '../../lib/runFilter';
import { suggestRunFilter } from '../../lib/runFilterSuggestion';
import { changedRunListChoiceCount } from '../../lib/runListChoiceCount';
import { RUN_KINDS } from '../../lib/runListUrl';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';
import { joinLabels } from '../../i18n/textJoining';

const runStatuses: RunStatus[] = ['queued', 'running', 'finished', 'failed', 'canceled'];
// selectで選ぶ種類は1つ。APIで複数を指定して保存したビューは、それを1つの選択肢として残す。
const KIND_OPTION_SEPARATOR = ',';

/**
 * Runの一覧の絞り込みの帯。検索欄、状態、実行種別、並び順を1つの帯に並べる。検索欄は検索式を
 * 確かめてから送るので、入力したそばから絞り込む共通の検索欄（ListFilterSearch）ではなく、
 * ［絞り込み］で送るフォームにする。スマートフォンでは、最初の画面にRunの行が入るよう、3つの
 * 選択欄を1つのボタンの中へ畳む。
 */
export function RunToolbar({
  searchText,
  filterRejection,
  status,
  kinds,
  sort,
  metricNames,
  onSearch,
  onStatusChange,
  onKindsChange,
  onSortChange,
}: {
  searchText: string;
  /** 検索したフィルタをAPIが拒んだ理由。構文エラーと同じように出し、再試行は付けない。 */
  filterRejection: string | null;
  status: string;
  kinds: RunKind[];
  sort: string;
  metricNames: string[];
  onSearch: (searchText: string) => void;
  onStatusChange: (status: string) => void;
  onKindsChange: (kinds: RunKind[]) => void;
  onSortChange: (sort: string) => void;
}) {
  useLocale();
  const isPhone = useMediaQuery(narrowerThan('sm'));
  const [searchInput, setSearchInput] = useState(searchText);
  // 前回の検索で拒まれたフィルタ。メッセージは描画のたびに文章にするので、表示言語を
  // 変えても追従する。
  const [rejectedFilter, setRejectedFilter] = useState<string | null>(null);
  // ほかの場所で適用した検索（保存ビュー、アドレス）は、ここに入力したものを置き換える。
  const [appliedSearchText, setAppliedSearchText] = useState(searchText);
  if (appliedSearchText !== searchText) {
    setAppliedSearchText(searchText);
    setSearchInput(searchText);
    setRejectedFilter(null);
  }
  const kindValue = kinds.join(KIND_OPTION_SEPARATOR);
  const sortedMetric = parseMetricRunSort(sort);
  // このページにそのメトリクスが無くても、今のメトリクスでの並べ替えを選べるように残す。
  const sortMetricNames =
    sortedMetric && !metricNames.includes(sortedMetric.key)
      ? [sortedMetric.key, ...metricNames]
      : metricNames;

  const statusOptions: ListFilterOption<string>[] = [
    { value: '', label: text.allStatus },
    ...runStatuses.map((value) => ({ value, label: text[value] })),
  ];
  const kindOptions: ListFilterOption<string>[] = [
    { value: '', label: text.allKinds },
    ...(kinds.length > 1 ? [{ value: kindValue, label: joinLabels(kinds.map((kind) => text[kind])) }] : []),
    ...RUN_KINDS.map((value) => ({ value, label: text[value] })),
  ];
  const sortOptions: ListFilterOption<string>[] = [
    { value: 'newest', label: text.newest },
    { value: 'oldest', label: text.oldest },
    { value: 'name', label: text.byName },
    ...sortMetricNames.flatMap((name) => [
      { value: metricRunSort(name, 'desc'), label: textTemplates.metricDescending(`metrics.${name}`) },
      { value: metricRunSort(name, 'asc'), label: textTemplates.metricAscending(`metrics.${name}`) },
    ]),
  ];

  const changedCount = changedRunListChoiceCount({ status, kinds, sort });

  const syntaxError = rejectedFilter === null ? null : findRunFilterSyntaxError(rejectedFilter);
  const filterError = syntaxError ?? filterRejection;
  // `loss < 0.2`のような比較をRunの名前として検索したなら、たぶんメトリクスのつもりだった。
  const suggestedFilter = suggestRunFilter(searchText);

  function submitSearch(input = searchInput) {
    const conditions = toRunSearchConditions(input);
    const filter = 'filter' in conditions ? conditions.filter : null;
    const isRefused = filter !== null && findRunFilterSyntaxError(filter) !== null;
    setRejectedFilter(isRefused ? filter : null);
    if (!isRefused) onSearch(input.trim());
  }

  return (
    <>
      <ListFilterBar label={text.runFilters} className="run-filter-bar">
        <form
          className="toolbar-search"
          onSubmit={(event) => {
            event.preventDefault();
            submitSearch();
          }}
        >
          <Search size={16} />
          <input
            aria-label={text.search}
            aria-invalid={filterError ? true : undefined}
            placeholder={text.queryHint}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <button className="button small" type="submit">
            {text.filter}
          </button>
        </form>
        <ListFilterFold
          label={text.runListChoices}
          changedCount={changedCount}
          changedCountLabel={textTemplates.changedRunListChoices(changedCount)}
          folded={isPhone}
        >
          <ListFilterSelect label={text.status} value={status} options={statusOptions} onChange={onStatusChange} />
          <ListFilterSelect
            label={text.kind}
            value={kindValue}
            options={kindOptions}
            onChange={(value) =>
              onKindsChange(value ? (value.split(KIND_OPTION_SEPARATOR) as RunKind[]) : [])
            }
          />
          <ListFilterSelect label={text.sort} value={sort} options={sortOptions} onChange={onSortChange} />
        </ListFilterFold>
      </ListFilterBar>
      <ErrorNotice message={filterError} />
      {suggestedFilter && !filterError && (
        <p className="notice action-notice" role="status">
          {textTemplates.filterSuggestion(searchText, suggestedFilter)}{' '}
          <button
            type="button"
            className="button small"
            onClick={() => submitSearch(suggestedFilter)}
          >
            {text.searchWithSuggestion}
          </button>
        </p>
      )}
    </>
  );
}
