import { describe, expect, it } from 'vitest';
import { distributionContentDigest, normalizeDistributionInput } from './distributionDigest.js';

const languageHours = {
  kind: 'categorical' as const,
  key: 'language_hours',
  categories: [
    { label: 'ja', value: 12.5 },
    { label: 'en', value: 40 },
  ],
};

const digestOf = (item: Parameters<typeof normalizeDistributionInput>[0]) =>
  distributionContentDigest(normalizeDistributionInput(item));

describe('分布の正規化とdigest', () => {
  it('valueTypeを省けばamount、unitを省けばnullとして同じdigestになる', () => {
    expect(normalizeDistributionInput(languageHours)).toEqual({
      key: 'language_hours',
      unit: null,
      content: { kind: 'categorical', valueType: 'amount', categories: languageHours.categories },
    });
    expect(digestOf(languageHours)).toBe(
      digestOf({ ...languageHours, valueType: 'amount', unit: null }),
    );
  });

  it('値・値の意味・単位・ラベルの並びが違えばdigestが変わる', () => {
    const base = digestOf(languageHours);
    expect(digestOf({ ...languageHours, valueType: 'score' })).not.toBe(base);
    expect(digestOf({ ...languageHours, unit: 'hours' })).not.toBe(base);
    expect(
      digestOf({ ...languageHours, categories: [...languageHours.categories].reverse() }),
    ).not.toBe(base);
    expect(
      digestOf({ ...languageHours, categories: [{ label: 'ja', value: 12.5 }, { label: 'en', value: 41 }] }),
    ).not.toBe(base);
  });

  it('keyは記録先なのでdigestに含めない', () => {
    expect(digestOf({ ...languageHours, key: 'another_key' })).toBe(digestOf(languageHours));
  });

  it('DBから読み戻してオブジェクトのキーの順が変わっても同じdigestになる', () => {
    const normalized = normalizeDistributionInput({
      kind: 'histogram',
      key: 'segment_seconds',
      edges: [0, 1, 2],
      values: [3, 4],
      unit: 'count',
    });
    const reordered = {
      content: { values: [3, 4], edges: [0, 1, 2], kind: 'histogram' as const },
      unit: 'count',
    };
    expect(distributionContentDigest(reordered)).toBe(distributionContentDigest(normalized));
    expect(distributionContentDigest(normalized)).toMatch(/^[0-9a-f]{64}$/);
  });
});
