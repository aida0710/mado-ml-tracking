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
 * 断片を区切りの後で折り返した行。等幅の文字で1行に`lineChars`文字入るとし、1行より長い断片は
 * 文字の途中でも折る。
 */
function wrapPieces(pieces: readonly string[], lineChars: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const piece of pieces) {
    if (line.length + piece.length <= lineChars) {
      line += piece;
      continue;
    }
    if (line) lines.push(line);
    let rest = piece;
    while (rest.length > lineChars) {
      lines.push(rest.slice(0, lineChars));
      rest = rest.slice(lineChars);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * `lines`行に収めたキーの行。収まればそのまま折り返す。収まらなければ、最初の段（`evaluation.`）と、
 * 入るだけ長い末尾の段（`mean_abs_error_seconds`）を残して間を「…」にする。最初の段が1行に
 * 入らない幅では、末尾の段だけを残す（`…error_seconds`）。末尾の1段も入らなければ、末尾の文字を
 * 入るだけ残す。呼び出し側は行をそのまま（折り返さずに）出す。
 */
export function fitKeyLines(key: string, fit: { lineChars: number; lines: number }): string[] {
  // 幅の狭い列でも1行に1文字は入るものとして扱い、折り返しを終わらせる。
  const lineChars = Math.max(1, Math.floor(fit.lineChars));
  const fits = (lines: readonly string[]) => lines.length <= fit.lines;
  const pieces = splitAtKeySeparators(key);
  const wrapped = wrapPieces(pieces, lineChars);
  if (fits(wrapped)) return wrapped;
  const headWithEllipsis = `${pieces[0] ?? ''}${ELLIPSIS}`;
  // 最初の段を途中で折ると、どの段の続きか読めなくなるので、1行に入るときだけ残す。
  if (headWithEllipsis.length <= lineChars) {
    for (let start = 2; start < pieces.length; start++) {
      const shortened = wrapPieces([headWithEllipsis, ...pieces.slice(start)], lineChars);
      if (fits(shortened)) return shortened;
    }
  }
  for (let start = 1; start < pieces.length; start++) {
    const tailOnly = wrapPieces([ELLIPSIS, ...pieces.slice(start)], lineChars);
    if (fits(tailOnly)) return tailOnly;
  }
  return wrapPieces([`${ELLIPSIS}${key.slice(-(lineChars * fit.lines - ELLIPSIS.length))}`], lineChars);
}
