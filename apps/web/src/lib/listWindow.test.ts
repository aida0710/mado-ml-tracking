import { describe, expect, it } from 'vitest';
import { matchesListSearch, takeListWindow } from './listWindow';

describe('一覧の検索', () => {
  it('どれかの欄が検索の文字を含めば合う。大文字と小文字は区別しない', () => {
    expect(matchesListSearch('ASR', ['speech-asr-v2', 'audio'])).toBe(true);
    expect(matchesListSearch('audio', ['speech-asr-v2', 'Audio'])).toBe(true);
    expect(matchesListSearch('tts', ['speech-asr-v2', null, undefined])).toBe(false);
  });

  it('検索が空か空白だけなら、全部が合う', () => {
    expect(matchesListSearch('  ', ['anything'])).toBe(true);
  });
});

describe('一覧のうち画面に並べる分', () => {
  const items = ['a', 'b', 'c', 'd', 'e'];
  const keyOf = (item: string) => item;

  it('先頭から決めた件数だけを並べる', () => {
    expect(takeListWindow(items, { size: 2, pinnedKey: undefined, keyOf })).toEqual(['a', 'b']);
  });

  it('選んでいる項目は、件数の先にあっても元の順で残す', () => {
    expect(takeListWindow(items, { size: 2, pinnedKey: 'd', keyOf })).toEqual(['a', 'b', 'd']);
  });
});
