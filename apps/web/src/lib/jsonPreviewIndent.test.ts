import { describe, expect, it } from 'vitest';
import { indentSingleLineJson } from './jsonPreviewIndent';

describe('1行のJSONのプレビュー', () => {
  it('1行のオブジェクトは2文字ずつ字下げし、キーと値の間に空白を置く', () => {
    expect(indentSingleLineJson('{"a":1,"b":{"c":[true,null]},"d":[],"e":{}}')).toBe(
      ['{', '  "a": 1,', '  "b": {', '    "c": [', '      true,', '      null', '    ]', '  },', '  "d": [],', '  "e": {}', '}'].join('\n'),
    );
  });

  it('数の書き方と文字列の中の記号・空白・エスケープは元のまま残す', () => {
    expect(indentSingleLineJson('[12345678901234567890, 1.0, "a, b: {c}", "q\\"x"]')).toBe(
      ['[', '  12345678901234567890,', '  1.0,', '  "a, b: {c}",', '  "q\\"x"', ']'].join('\n'),
    );
  });

  it('改行のあるJSON、JSONでないテキスト、途中で切れたJSONは元のまま返す', () => {
    const multiline = '{\n    "a": 1\n}';
    expect(indentSingleLineJson(multiline)).toBe(multiline);
    expect(indentSingleLineJson('step=1 loss=0.5')).toBe('step=1 loss=0.5');
    expect(indentSingleLineJson('{"a": [1, 2')).toBe('{"a": [1, 2');
    expect(indentSingleLineJson('"just a string"')).toBe('"just a string"');
  });
});
