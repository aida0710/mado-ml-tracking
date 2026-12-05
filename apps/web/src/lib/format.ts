import { formatBytes as formatBytesInLocale } from '@mado/design-system/format';
import { memoizePerIntlLocale } from '../i18n/intlFormatterCache';
import { getIntlLocale } from '../i18n/locale';

// 英語の短い日付（12/5/26）は月と日の順も年も取り違えやすいので、月を名前で出す（Dec 5, 2026）。
// 日本語の短い日付（2026/12/05）は取り違えない。
const dateStyleOf = (intlLocale: string): 'short' | 'medium' =>
  intlLocale.startsWith('ja') ? 'short' : 'medium';
const getDateTimeFormat = memoizePerIntlLocale(
  (intlLocale) => new Intl.DateTimeFormat(intlLocale, { dateStyle: dateStyleOf(intlLocale), timeStyle: 'short' }),
);
export const formatDate = (value: string | null) =>
  value ? getDateTimeFormat().format(new Date(value)) : '—';
// 同じ1分の間のログの行や最後の応答は、秒まで出さないと見分けられない。
const getDateTimeSecondsFormat = memoizePerIntlLocale(
  (intlLocale) => new Intl.DateTimeFormat(intlLocale, { dateStyle: dateStyleOf(intlLocale), timeStyle: 'medium' }),
);
/** ISO形式の時刻か、図の実時間のxの値のような、epochからのミリ秒。 */
export const formatDateTimeSeconds = (value: string | number | null) =>
  value === null || value === '' ? '—' : getDateTimeSecondsFormat().format(new Date(value));
// ツールチップのように単独で出すメトリクスやパラメータの値に足りる桁数。
const NUMBER_SIGNIFICANT_DIGITS = 6;
// この範囲の外の数は、ふつうに書くと0が並んで（0.0000000000000000139）桁を数えられないので、
// 指数で書く。図の目盛り（lib/chartTicks.ts）と同じ`1.39e-17`の形にそろえる。
const EXPONENT_BELOW = 1e-4;
const EXPONENT_AT_OR_ABOVE = 1e15;
const getNumberFormat = memoizePerIntlLocale(
  (intlLocale) => new Intl.NumberFormat(intlLocale, { maximumSignificantDigits: NUMBER_SIGNIFICANT_DIGITS }),
);

/** `1.39449e-17`、`2.5e+15`。仮数部は有効桁数までにし、末尾の0は落とす。 */
export function formatExponent(value: number, significantDigits: number): string {
  const [mantissa = '', exponent = ''] = value.toExponential(significantDigits - 1).split('e');
  const trimmed = mantissa.includes('.') ? mantissa.replace(/\.?0+$/, '') : mantissa;
  return `${trimmed}e${exponent}`;
}

const needsExponent = (value: number) => {
  const magnitude = Math.abs(value);
  return magnitude !== 0 && Number.isFinite(value) && (magnitude < EXPONENT_BELOW || magnitude >= EXPONENT_AT_OR_ABOVE);
};

export const formatNumber = (value: number) =>
  needsExponent(value) ? formatExponent(value, NUMBER_SIGNIFICANT_DIGITS) : getNumberFormat().format(value);
/** 百分率の値（0〜100）。分布の割合に使う。 */
export const formatPercent = (value: number) => `${formatNumber(value)}%`;
// 表のセルは有効数字4桁で出す。ツールチップには元の値を残す。
const TABLE_SIGNIFICANT_DIGITS = 4;
// 英語なら1.2M、日本語なら120万のように、大きな数を表示言語の書き方で出す。
const getCompactNumberFormat = memoizePerIntlLocale(
  (intlLocale) =>
    new Intl.NumberFormat(intlLocale, { maximumSignificantDigits: TABLE_SIGNIFICANT_DIGITS, notation: 'compact' }),
);
/** 表のセルの数。とても小さい数とcompactでも長くなる数は、formatNumberと同じ指数の形にする。 */
export const formatCompactNumber = (value: number) =>
  needsExponent(value)
    ? formatExponent(value, TABLE_SIGNIFICANT_DIGITS)
    : getCompactNumberFormat().format(value);
/** バイト数を今の表示言語で（"1.5 MiB"）。1024で割り、2進の単位で書く（デザインシステムのformatBytes）。 */
export const formatBytes = (bytes: number): string => formatBytesInLocale(bytes, getIntlLocale());
export function formatDuration(start: string | null, end: string | null): string {
  if (!start) return '—';
  const seconds = Math.max(
    0,
    Math.floor(((end ? new Date(end).getTime() : Date.now()) - new Date(start).getTime()) / 1000),
  );
  return seconds < 60
    ? `${seconds}s`
    : `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
}
export function formatValue(value: unknown): string {
  return value === null || value === undefined
    ? '—'
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);
}

// RunのidはUUID。名前を（まだ）読み込んでいないRunは、その最初の区切りで示す。
const SHORT_RUN_ID_LENGTH = 8;
export const shortRunId = (runId: string) => runId.slice(0, SHORT_RUN_ID_LENGTH);
