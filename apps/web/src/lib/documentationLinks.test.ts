import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from '../i18n/locale';
import { documentationUrl, LAUNCHER_SETUP_DOCUMENT } from './documentationLinks';

afterEach(() => setLocale('ja'));

describe('ドキュメントへのリンク', () => {
  it('日本語の画面では日本語のページを開く', () => {
    setLocale('ja');
    expect(documentationUrl(LAUNCHER_SETUP_DOCUMENT)).toBe(
      'https://aida0710.github.io/mado-ml-tracking/compute/sites#prepare-a-launcher',
    );
  });

  it('英語の画面では/en/の下の英語のページを開く', () => {
    setLocale('en');
    expect(documentationUrl(LAUNCHER_SETUP_DOCUMENT)).toBe(
      'https://aida0710.github.io/mado-ml-tracking/en/compute/sites#prepare-a-launcher',
    );
  });
});
