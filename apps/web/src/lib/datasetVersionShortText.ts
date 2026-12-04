// データセットのバージョンの表に出す、URIとdigestの短い形。全体はtitle属性と詳細で見せる。

// digestは「sha256:」と先頭8桁・末尾6桁を残す。同じデータセットのバージョンどうしを見分けるには足りる。
const DIGEST_HEAD_DIGITS = 8;
const DIGEST_TAIL_DIGITS = 6;
// URIは置き場所の頭（スキームとバケットなど）と、末尾（ファイルやフォルダの名前）を残す。表の列の幅に
// 2行で収まる長さ。
const URI_HEAD_LENGTH = 28;
const URI_TAIL_LENGTH = 18;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const UUID_SHOWN_LENGTH = 8;

/** 中ほどを「…」にして`head`文字と`tail`文字を残す。もともと短ければそのまま。 */
function elideMiddle(value: string, { head, tail }: { head: number; tail: number }): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(value.length - tail)}`;
}

export function shortenDatasetDigest(digest: string): string {
  const separator = digest.indexOf(':');
  const algorithm = separator >= 0 ? digest.slice(0, separator + 1) : '';
  return elideMiddle(digest, { head: algorithm.length + DIGEST_HEAD_DIGITS, tail: DIGEST_TAIL_DIGITS });
}

/** URIの中のid（Runの出力の置き場所など）は先頭の区切りまでに縮めてから、長ければ中ほどを略す。 */
export function shortenDatasetUri(uri: string): string {
  const withShortIds = uri.replace(UUID, (id) => `${id.slice(0, UUID_SHOWN_LENGTH)}…`);
  return elideMiddle(withShortIds, { head: URI_HEAD_LENGTH, tail: URI_TAIL_LENGTH });
}
