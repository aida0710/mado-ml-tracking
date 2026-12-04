import { afterEach, describe, expect, it } from 'vitest';
import { setLocale } from './locale';
import { text } from './catalog';
import { workerCoverageText } from './workerCoverage';

afterEach(() => setLocale('ja'));

describe('全体設定のworkerの案内', () => {
  it.each(['ja', 'en'] as const)(
    'Projectごとの確かめ先は、プロジェクトのサイドバーの名前で書く（%s）',
    (locale) => {
      setLocale(locale);
      expect(workerCoverageText.workerCoverageAnyProjectHint).toContain(text.compute);
    },
  );
});
