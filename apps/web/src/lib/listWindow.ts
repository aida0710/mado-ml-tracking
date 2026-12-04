/** 一度に並べる行の数。ここまでなら1〜2画面で読める。それより多い一覧は検索で絞るか、続きを開く。 */
export const LIST_WINDOW_SIZE = 30;

/** 検索欄を出し始める件数。これより少ない一覧は見渡せるので、欄を足さない。 */
export const LIST_SEARCH_MIN_ITEMS = 10;

/** `search`の文字を、項目のどれかの欄が含むか（大文字と小文字は区別しない）。空なら全部が合う。 */
export function matchesListSearch(search: string, fields: readonly (string | null | undefined)[]): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => field?.toLowerCase().includes(needle));
}

/**
 * 一覧のうち画面に並べる分。先頭から`size`件と、選んでいる項目（`pinnedKey`。その先にあっても、
 * 選んだ行が一覧から消えないように）を、元の順のまま返す。
 */
export function takeListWindow<T>(
  items: readonly T[],
  { size, pinnedKey, keyOf }: { size: number; pinnedKey: string | undefined; keyOf: (item: T) => string },
): T[] {
  return items.filter((item, index) => index < size || keyOf(item) === pinnedKey);
}
