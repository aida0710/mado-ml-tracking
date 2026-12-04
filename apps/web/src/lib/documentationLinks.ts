import { getLocale } from '../i18n/locale';

// 利用者向けのドキュメント（pages/をVitePressで公開したもの。README.md）。英語のページは/en/の下にある。
const DOCUMENTATION_SITE_URL = 'https://aida0710.github.io/mado-ml-tracking/';

/** ドキュメントのページ（`compute/sites#prepare-a-launcher`のような、サイトの根からのパス）の、表示言語のURL。 */
export function documentationUrl(pagePath: string): string {
  const languagePrefix = getLocale() === 'en' ? 'en/' : '';
  return `${DOCUMENTATION_SITE_URL}${languagePrefix}${pagePath}`;
}

/** ランチャーを用意してsiteへ投入できるようにする手順（pages/compute/sites.md）。 */
export const LAUNCHER_SETUP_DOCUMENT = 'compute/sites#prepare-a-launcher';
