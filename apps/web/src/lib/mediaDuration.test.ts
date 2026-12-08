import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '../i18n/locale';
import { formatMediaDuration } from './mediaDuration';

afterEach(() => setLocale('ja'));

describe('formatMediaDuration', () => {
  it('1時間以上は、桁区切りと小数1桁の時間にする', () => {
    expect(formatMediaDuration(1234.56 * 3600)).toBe('1,234.6 時間');
    expect(formatMediaDuration(3600)).toBe('1 時間');
  });

  it('1時間未満は分、1分未満は秒にする', () => {
    expect(formatMediaDuration(90)).toBe('1.5 分');
    expect(formatMediaDuration(42.25)).toBe('42.3 秒');
    expect(formatMediaDuration(0)).toBe('0 秒');
  });

  it('英語の画面では英語の単位にする', () => {
    setLocale('en');
    expect(formatMediaDuration(12.5 * 3600)).toBe('12.5 hr');
    expect(formatMediaDuration(90)).toBe('1.5 min');
  });
});
