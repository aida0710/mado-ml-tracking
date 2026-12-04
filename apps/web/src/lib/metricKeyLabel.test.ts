import { describe, expect, it } from 'vitest';
import { fitKeyLines, splitAtKeySeparators } from './metricKeyLabel';

const twoLines = { lineChars: 15, lines: 2 };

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

  it('収まるキーは区切りの後で折り返すだけにする', () => {
    expect(fitKeyLines('train.loss', twoLines)).toEqual(['train.loss']);
    expect(fitKeyLines('learning_rate', { lineChars: 10, lines: 2 })).toEqual(['learning_', 'rate']);
  });

  it('先頭が同じ長いキーは、最初の段と違う末尾を残して間を省くので見分けられる', () => {
    const matchRate = fitKeyLines('evaluation.duration_match_rate', twoLines);
    const meanError = fitKeyLines('evaluation.duration_mean_abs_error_seconds', twoLines);
    expect(matchRate).toEqual(['evaluation.…', 'match_rate']);
    expect(meanError).toEqual(['evaluation.…', 'error_seconds']);
  });

  it('1行の幅が広ければ、省く段が減る', () => {
    expect(fitKeyLines('evaluation.duration_mean_abs_error_seconds', { lineChars: 24, lines: 2 })).toEqual([
      'evaluation.duration_',
      'mean_abs_error_seconds',
    ]);
  });

  it('最初の段が1行に入らない幅では、末尾の段だけを残す', () => {
    expect(fitKeyLines('evaluation.duration_mean_abs_error_seconds', { lineChars: 10, lines: 2 })).toEqual([
      '…error_',
      'seconds',
    ]);
  });

  it('どの行も1行の文字数を超えない', () => {
    for (const lineChars of [4, 9, 15, 22]) {
      const lines = fitKeyLines('metrics/evaluation.duration_mean_abs_error_seconds', { lineChars, lines: 2 });
      expect(lines.length).toBeLessThanOrEqual(2);
      for (const line of lines) expect(line.length).toBeLessThanOrEqual(lineChars);
    }
  });

  it('区切りの無い長いキーは、末尾の文字を入るだけ残す', () => {
    const key = 'a'.repeat(30) + 'TAIL'.repeat(3);
    const lines = fitKeyLines(key, twoLines);
    expect(lines.join('')).toHaveLength(30);
    expect(lines[0]!.startsWith('…')).toBe(true);
    expect(lines.join('').endsWith('TAILTAILTAIL')).toBe(true);
  });
});
