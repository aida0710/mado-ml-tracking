import type { FieldSuggestions } from '../types/form';
import { isSystemMetricKey } from './systemMetricKeys';

/**
 * メトリクス名の欄の入力候補。記録済みの名前のうち、入力した文字を含むもの（大文字と小文字は
 * 区別しない）。空の欄ではすべてを出し、候補があることを入力の前から見せる。目的に選ぶことの
 * 多い学習・評価のメトリクスを先に、workerやSDKが記録するシステムメトリクス（system.…）を後に置く。
 */
export function suggestMetricNames(value: string, recordedNames: readonly string[]): FieldSuggestions {
  const typed = value.trim().toLowerCase();
  const matches = recordedNames.filter((name) => name.toLowerCase().includes(typed));
  return {
    items: [
      ...matches.filter((name) => !isSystemMetricKey(name)),
      ...matches.filter(isSystemMetricKey),
    ],
  };
}
