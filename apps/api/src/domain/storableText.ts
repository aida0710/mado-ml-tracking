// uフラグでは対になったサロゲートは1つの文字として読むので、対になっていないものだけに一致する。
const UNPAIRED_SURROGATE_PATTERN = /\p{Surrogate}/u;

/** isStorableTextが偽のときに返す理由（英語）。 */
export const UNSTORABLE_TEXT_MESSAGE = 'must not contain NUL or unpaired surrogates';

/**
 * PostgreSQLのtextとjsonbに保存して、同じ文字列として読み戻せるか。NULはtextもjsonbも拒む
 * （検証をすり抜けるとサーバーの障害の503になる）。対になっていないサロゲートはUTF-8にできず、
 * pgがU+FFFDに置き換えて別の文字列として保存するか、jsonbが不正なJSONとして拒む。
 */
export function isStorableText(value: string): boolean {
  return !value.includes('\u0000') && !UNPAIRED_SURROGATE_PATTERN.test(value);
}
