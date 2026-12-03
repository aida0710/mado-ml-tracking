/**
 * キーを並べ替えたJSON。jsonbはオブジェクトのキーの順を変えるので、DBから読み戻した値と
 * 送られた値のdigestを等しく比べられるようにする。undefinedの項目は省く（JSON.stringifyと同じ）。
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
