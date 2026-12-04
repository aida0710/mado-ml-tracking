// メトリクス名の区切り。`evaluation.duration_match_rate`や`system/gpu-0`のように、空白の代わりに
// これらで語をつなぐ。
const METRIC_NAME_SEPARATOR_AFTER = /(?<=[._/-])/;

/**
 * メトリクス名を区切りの直後で分ける。表の見出しで、空白の無い長い名前を語の切れ目で折り返すのに
 * 使う（つなげると元の名前に戻る）。
 */
export function splitMetricNameAtSeparators(name: string): string[] {
  return name.split(METRIC_NAME_SEPARATOR_AFTER).filter((segment) => segment.length > 0);
}
