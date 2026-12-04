// メトリクス・パラメータ・タグのキー（evaluation.duration_match_rate）を、狭い場所で見分けられる
// ように出す。キーは区切り（. _ / -）の後で折り返し、入りきらなければ先頭の段と末尾を残して間を
// 省く。同じ先頭を持つキーは、違いが末尾にあることが多いため。

const KEY_SEPARATOR_AFTER = /(?<=[._/-])/;
const ELLIPSIS = '…';

/** 区切りの直後で分けたキーの断片。つなげると元のキーに戻る。 */
export function splitAtKeySeparators(key: string): string[] {
  return key.split(KEY_SEPARATOR_AFTER).filter(Boolean);
}

/**
 * 断片を区切りの後で折り返したときの行数。等幅の文字で1行に`lineChars`文字入るとし、1行より長い
 * 断片はどこでも折る（CSSの`overflow-wrap: anywhere`と同じ）。
 */
function countWrappedLines(pieces: readonly string[], lineChars: number): number {
  let lines = 1;
  let used = 0;
  for (const piece of pieces) {
    if (used + piece.length <= lineChars) {
      used += piece.length;
      continue;
    }
    if (used > 0) lines += 1;
    lines += Math.ceil(piece.length / lineChars) - 1;
    used = piece.length % lineChars || lineChars;
  }
  return lines;
}

/**
 * `lines`行に収まるキーの書き方。収まればそのまま、収まらなければ最初の段（`evaluation.`）と、
 * 入るだけ長い末尾の段（`mean_abs_error_seconds`）を残し、間を「…」にする。末尾の1段も入らなければ、
 * 末尾の文字を入るだけ残す。
 */
export function fitKeyLabel(key: string, { lineChars, lines }: { lineChars: number; lines: number }): string {
  const pieces = splitAtKeySeparators(key);
  if (countWrappedLines(pieces, lineChars) <= lines) return key;
  const [head = ''] = pieces;
  for (let start = 2; start < pieces.length; start++) {
    const tail = pieces.slice(start);
    if (countWrappedLines([`${head}${ELLIPSIS}`, ...tail], lineChars) <= lines)
      return `${head}${ELLIPSIS}${tail.join('')}`;
  }
  return `${ELLIPSIS}${key.slice(-(lineChars * lines - ELLIPSIS.length))}`;
}
