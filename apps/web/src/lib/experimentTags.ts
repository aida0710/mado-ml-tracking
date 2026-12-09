import type { Experiment } from '@mmt/contracts';

/** タグの値は4,000字まで入る。バッジでは読める長さで切り、全文はtitleに出す。 */
export const TAG_LABEL_MAX_CHARS = 40;

/** タグを`キー:値`の文字列にして、キーの順に並べる。 */
export function experimentTagLabels(tags: Experiment['tags']): string[] {
  return Object.entries(tags)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, value]) => `${key}:${value}`);
}

/**
 * 今のタグを、望むタグにするための変更（ExperimentUpdateのtags）。無くなったキーはnullにして消し、
 * 値の変わらないキーは含めない。
 */
export function tagChangesBetween(
  current: Experiment['tags'],
  wanted: Experiment['tags'],
): Record<string, string | null> {
  const changes: Record<string, string | null> = {};
  for (const [key, value] of Object.entries(wanted)) {
    if (current[key] !== value) changes[key] = value;
  }
  for (const key of Object.keys(current)) {
    if (!Object.hasOwn(wanted, key)) changes[key] = null;
  }
  return changes;
}
