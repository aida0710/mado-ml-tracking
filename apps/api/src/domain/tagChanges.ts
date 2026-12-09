/**
 * タグの変更（値がnullのキーは消す）を、DBの更新に渡す形に分ける。
 * `set`は足すか置き換える組、`removedKeys`は消すキー。
 */
export function splitTagChanges(changes: Record<string, string | null>): {
  set: Record<string, string>;
  removedKeys: string[];
} {
  const set: Record<string, string> = {};
  const removedKeys: string[] = [];
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) removedKeys.push(key);
    else set[key] = value;
  }
  return { set, removedKeys };
}
