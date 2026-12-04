import { describe, expect, it } from 'vitest';
import { fitKeyLabel, splitAtKeySeparators } from './metricKeyLabel';

const twoLines = { lineChars: 18, lines: 2 };

describe('狭い場所に出すキー', () => {
  it('区切りの直後で分け、つなげると元のキーに戻る', () => {
    expect(splitAtKeySeparators('evaluation.duration_match_rate')).toEqual([
      'evaluation.',
      'duration_',
      'match_',
      'rate',
    ]);
    expect(splitAtKeySeparators('train/loss-v2').join('')).toBe('train/loss-v2');
  });

  it('収まるキーはそのまま出す', () => {
    expect(fitKeyLabel('train.loss', twoLines)).toBe('train.loss');
    expect(fitKeyLabel('evaluation.samples', twoLines)).toBe('evaluation.samples');
  });

  it('先頭が同じ長いキーは、最初の段と違う末尾を残して間を省くので見分けられる', () => {
    const matchRate = fitKeyLabel('evaluation.duration_match_rate', twoLines);
    const meanError = fitKeyLabel('evaluation.duration_mean_abs_error_seconds', twoLines);
    expect(matchRate).toBe('evaluation.…match_rate');
    expect(meanError).toBe('evaluation.…mean_abs_error_seconds');
    expect(matchRate).not.toBe(meanError);
  });

  it('1行の幅が広ければ、省く段が減る', () => {
    expect(fitKeyLabel('evaluation.duration_match_rate', { lineChars: 20, lines: 2 })).toBe(
      'evaluation.duration_match_rate',
    );
  });

  it('区切りの無い長いキーは、末尾の文字を入るだけ残す', () => {
    const key = 'a'.repeat(30) + 'TAIL'.repeat(3);
    const fitted = fitKeyLabel(key, twoLines);
    expect(fitted).toHaveLength(36);
    expect(fitted.startsWith('…')).toBe(true);
    expect(fitted.endsWith('TAILTAILTAIL')).toBe(true);
  });
});
