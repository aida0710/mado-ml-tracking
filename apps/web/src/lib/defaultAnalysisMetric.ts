import { isSystemMetricKey } from './systemMetricKeys';

// 名前にこれを含むメトリクスは損失。学習が小さくしようとした値なので、Runを比べる軸になる。
const LOSS_NAME_PATTERN = /loss/i;
// 取り分けたデータで測ったことを示す名前の区切り。学習データの損失より、汎化の差が見える。
const HELD_OUT_NAME_PATTERN = /(^|[._/-])(val|valid|validation|eval|evaluation|test|dev)([._/-]|$)/i;

/**
 * 目的を決めていないRunの集合で、最初に選ぶメトリクス。検証の損失、ほかの損失、ほかの結果の
 * メトリクスの順に探す。システムメトリクス（マシンの様子）は、ほかに無いときだけ選ぶ。同じ
 * 順位の中は名前の順。
 */
export function defaultAnalysisMetricKey(metricKeys: readonly string[]): string | null {
  const sortedKeys = [...metricKeys].sort();
  const resultKeys = sortedKeys.filter((key) => !isSystemMetricKey(key));
  const lossKeys = resultKeys.filter((key) => LOSS_NAME_PATTERN.test(key));
  return (
    lossKeys.find((key) => HELD_OUT_NAME_PATTERN.test(key)) ??
    lossKeys[0] ??
    resultKeys[0] ??
    sortedKeys[0] ??
    null
  );
}
