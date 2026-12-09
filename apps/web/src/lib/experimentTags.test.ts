import { describe, expect, it } from 'vitest';
import { experimentTagLabels, tagChangesBetween } from './experimentTags';

describe('実験のタグ', () => {
  it('キー:値の文字列にして、キーの順に並べる', () => {
    expect(experimentTagLabels({ task: 'asr', modal: 'audio' })).toEqual([
      'modal:audio',
      'task:asr',
    ]);
  });

  it('変えた値と足したキーだけを送り、欄から消したキーはnullにする', () => {
    expect(
      tagChangesBetween(
        { modal: 'audio', stage: 'draft', task: 'asr' },
        { modal: 'text', task: 'asr', owner: 'someone' },
      ),
    ).toEqual({ modal: 'text', owner: 'someone', stage: null });
  });

  it('何も変えなければ、変更は空になる', () => {
    expect(tagChangesBetween({ modal: 'audio' }, { modal: 'audio' })).toEqual({});
  });
});
