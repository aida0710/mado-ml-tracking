// 全角の文字（漢字・かな・全角の記号・ハングル）。半角の文字のおよそ2つ分の幅を取る。
const WIDE_CHARACTER =
  /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦\u{20000}-\u{3FFFD}]/u;

/** 半角の文字を1、全角の文字を2と数えた、名前の幅。 */
export function lineageLabelWidth(label: string): number {
  return [...label].reduce((width, character) => width + (WIDE_CHARACTER.test(character) ? 2 : 1), 0);
}

/**
 * カードの名前を、欄に収まらないときCSSが縮める先頭と、縮めずに残す末尾（幅がtailWidthまで）に分ける。
 * 先頭が同じ項目（同じデータセットの、Runごとのバージョンなど）も末尾で見分けられる。どこで縮めるかを
 * 文字の数で決めると、日本語の名前は欄からはみ出し、CSSが残したかった末尾を切る。
 */
export function splitLineageLabel(label: string, tailWidth: number): { head: string; tail: string } {
  const characters = [...label];
  let tailStart = characters.length;
  let width = lineageLabelWidth(characters[tailStart - 1] ?? '');
  while (tailStart > 0 && width <= tailWidth) {
    tailStart -= 1;
    width += lineageLabelWidth(characters[tailStart - 1] ?? '');
  }
  return { head: characters.slice(0, tailStart).join(''), tail: characters.slice(tailStart).join('') };
}
