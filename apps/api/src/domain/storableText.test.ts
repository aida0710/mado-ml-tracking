import { describe, expect, it } from 'vitest';
import { isStorableText } from './storableText.js';

describe('PostgreSQLに保存できる文字列', () => {
  it('NULと、対になっていないサロゲートを含む文字列を拒む', () => {
    for (const value of ['a\u0000b', '\u0000', 'k\ud800', '\udc00k', '😀\ud800'])
      expect(isStorableText(value), JSON.stringify(value)).toBe(false);
  });

  it('対になったサロゲート（絵文字など）とほかの制御文字は通す', () => {
    for (const value of ['', 'ja', '言語ごとの時間', '\u{1f600}', 'tab\there', '\u007f'])
      expect(isStorableText(value), JSON.stringify(value)).toBe(true);
  });
});
