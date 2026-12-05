import { useState } from 'react';
import { LIST_WINDOW_SIZE, matchesListSearch, takeListWindow } from '../lib/listWindow';

/**
 * 全部を読み込んである一覧を、検索で絞り、決めた件数ずつ並べる。検索を変えたら件数は最初に戻す。
 * `fieldsOf`は検索で見る欄（名前など）。
 */
export function useListWindow<T>({
  items,
  keyOf,
  fieldsOf,
  pinnedKey,
}: {
  items: readonly T[];
  keyOf: (item: T) => string;
  fieldsOf: (item: T) => readonly (string | null | undefined)[];
  /** 選んでいる項目。件数の先にあっても並べる。 */
  pinnedKey: string | undefined;
}) {
  const [search, setSearchText] = useState('');
  const [size, setSize] = useState(LIST_WINDOW_SIZE);
  const matched = items.filter((item) => matchesListSearch(search, fieldsOf(item)));
  const shown = takeListWindow(matched, { size, pinnedKey, keyOf });
  return {
    search,
    setSearch: (next: string) => {
      setSearchText(next);
      setSize(LIST_WINDOW_SIZE);
    },
    shown,
    matchedCount: matched.length,
    hasMore: shown.length < matched.length,
    showMore: () => setSize((current) => current + LIST_WINDOW_SIZE),
  };
}
