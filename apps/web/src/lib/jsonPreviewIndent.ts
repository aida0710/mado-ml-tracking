// 1行に詰めて保存したJSON（json.dumpsの既定など）は、プレビューの幅で横に切れて読めない。
// プレビューでは字下げして出す。

// 字下げの幅。エディタやjqの既定と同じ。
const JSON_INDENT_WIDTH = 2;
// JSONで値の間に置ける空白。文字列の外のこれらは捨てて、字下げで置き換える。
const JSON_WHITESPACE = new Set([' ', '\t', '\n', '\r']);

function nextNonWhitespaceIndex(text: string, start: number): number {
  let index = start;
  while (index < text.length && JSON_WHITESPACE.has(text[index]!)) index += 1;
  return index;
}

/**
 * 字の並びだけを組み替えて字下げする。JSON.stringifyで書き直すと、大きな整数の桁や`1.0`の
 * ような数の書き方が変わり、ファイルの中身と違う値を見せてしまうので使わない。
 */
function indentJsonTokens(text: string): string {
  let indented = '';
  let depth = 0;
  let isInString = false;
  let isEscaped = false;
  const lineBreak = () => `\n${' '.repeat(depth * JSON_INDENT_WIDTH)}`;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (isInString) {
      indented += character;
      if (isEscaped) isEscaped = false;
      else if (character === '\\') isEscaped = true;
      else if (character === '"') isInString = false;
      continue;
    }
    if (JSON_WHITESPACE.has(character)) continue;
    if (character === '"') {
      isInString = true;
      indented += character;
    } else if (character === '{' || character === '[') {
      const closing = character === '{' ? '}' : ']';
      const nextIndex = nextNonWhitespaceIndex(text, index + 1);
      // 空のオブジェクトと配列は1行のままにする。
      if (text[nextIndex] === closing) {
        indented += `${character}${closing}`;
        index = nextIndex;
        continue;
      }
      depth += 1;
      indented += `${character}${lineBreak()}`;
    } else if (character === '}' || character === ']') {
      depth -= 1;
      indented += `${lineBreak()}${character}`;
    } else if (character === ',') {
      indented += `,${lineBreak()}`;
    } else if (character === ':') {
      indented += ': ';
    } else {
      indented += character;
    }
  }
  return indented;
}

/**
 * 1行のJSONのオブジェクトか配列なら字下げしたテキスト、それ以外（書いた人が改行したもの、
 * JSONとして読めないもの、先頭だけ読んで途中で切れたもの）は元のまま。
 */
export function indentSingleLineJson(content: string): string {
  const trimmed = content.trim();
  if (trimmed.includes('\n') || !(trimmed.startsWith('{') || trimmed.startsWith('['))) return content;
  try {
    JSON.parse(trimmed);
  } catch {
    return content;
  }
  return indentJsonTokens(trimmed);
}
