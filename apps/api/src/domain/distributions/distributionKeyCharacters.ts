import { containsControlCharacter } from '@mmt/contracts';
import { isStorableText } from '../storableText.js';

/** hasAllowedDistributionKeyCharactersが偽のときに返す理由（英語）。 */
export const DISTRIBUTION_KEY_CHARACTERS_MESSAGE =
  'must not contain control characters or unpaired surrogates';

/**
 * 分布のkeyに使える文字だけか。keyはグラフのパネルの名前と選択肢に出すので制御文字を拒み、
 * 記録と同じ文字列で引けるよう、DBに保存できない文字（isStorableText）も拒む。記録の入力
 * （422 distribution_invalid）と、読み取り・パネルのkey（422 invalid_request）で同じ規則を使う。
 */
export function hasAllowedDistributionKeyCharacters(key: string): boolean {
  return !containsControlCharacter(key) && isStorableText(key);
}
