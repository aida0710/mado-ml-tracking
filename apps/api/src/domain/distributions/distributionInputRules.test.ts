import {
  DISTRIBUTION_KEY_MAX_LENGTH,
  DISTRIBUTION_LABEL_MAX_LENGTH,
  DISTRIBUTION_MAX_BINS,
  DISTRIBUTION_MAX_CATEGORIES,
  DISTRIBUTION_UNIT_MAX_LENGTH,
} from '@mmt/contracts';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../errors.js';
import {
  assertDistributionInputsValid,
  assertNoDuplicateDistributionItems,
  findDistributionInputViolation,
} from './distributionInputRules.js';
import type { DistributionInputShape } from './distributionValidation.js';

function categorical(overrides: Partial<Extract<DistributionInputShape, { kind: 'categorical' }>> = {}) {
  return {
    kind: 'categorical' as const,
    key: 'language_hours',
    unit: 'hours',
    categories: [
      { label: 'ja', value: 12.5 },
      { label: 'en', value: 40 },
    ],
    ...overrides,
  };
}

function histogram(overrides: Partial<Extract<DistributionInputShape, { kind: 'histogram' }>> = {}) {
  return {
    kind: 'histogram' as const,
    key: 'segment_seconds',
    edges: [0, 1, 2, 4],
    values: [3, 0, 7],
    ...overrides,
  };
}

const field = (item: DistributionInputShape) => findDistributionInputViolation(item)?.field ?? null;
const categoriesOf = (count: number) =>
  Array.from({ length: count }, (_, index) => ({ label: `class-${index}`, value: index }));

function thrownError(operation: () => void): DomainError {
  try {
    operation();
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error('expected a DomainError');
}

describe('分布の記録の入力の規則', () => {
  it('規則に合うカテゴリとヒストグラムを通す', () => {
    expect(field(categorical())).toBeNull();
    expect(field(histogram())).toBeNull();
    expect(field(categorical({ unit: null, valueType: 'score' }))).toBeNull();
    expect(field(categorical({ unit: undefined }))).toBeNull();
  });

  it('keyは1〜250文字で、制御文字と対になっていないサロゲートを含まない', () => {
    expect(field(categorical({ key: 'k'.repeat(DISTRIBUTION_KEY_MAX_LENGTH) }))).toBeNull();
    expect(field(categorical({ key: 'k'.repeat(DISTRIBUTION_KEY_MAX_LENGTH + 1) }))).toBe('key');
    expect(field(categorical({ key: '' }))).toBe('key');
    expect(field(categorical({ key: 'line\nbreak' }))).toBe('key');
    expect(field(categorical({ key: 'nul\u0000key' }))).toBe('key');
    expect(field(categorical({ key: 'k\ud800' }))).toBe('key');
    expect(field(categorical({ key: '\udc00k' }))).toBe('key');
    // 対になったサロゲート（絵文字など）は1つの文字なので通す。
    expect(field(categorical({ key: '言語ごとの時間\u{1f4ca}' }))).toBeNull();
  });

  it('unitは1〜32文字かnullで、NULと対になっていないサロゲートを含まない', () => {
    expect(field(categorical({ unit: 'u'.repeat(DISTRIBUTION_UNIT_MAX_LENGTH) }))).toBeNull();
    expect(field(categorical({ unit: 'u'.repeat(DISTRIBUTION_UNIT_MAX_LENGTH + 1) }))).toBe('unit');
    expect(field(categorical({ unit: '' }))).toBe('unit');
    expect(field(categorical({ unit: 'h\u0000' }))).toBe('unit');
    expect(field(categorical({ unit: 'h\ud800' }))).toBe('unit');
    expect(field(histogram({ unit: 'h\udfff' }))).toBe('unit');
  });

  it('カテゴリは1〜1000個で、ラベルは1〜200文字の重複なし', () => {
    expect(field(categorical({ categories: categoriesOf(DISTRIBUTION_MAX_CATEGORIES) }))).toBeNull();
    expect(field(categorical({ categories: categoriesOf(DISTRIBUTION_MAX_CATEGORIES + 1) }))).toBe(
      'categories',
    );
    expect(field(categorical({ categories: [] }))).toBe('categories');
    expect(
      field(categorical({ categories: [{ label: 'l'.repeat(DISTRIBUTION_LABEL_MAX_LENGTH), value: 1 }] })),
    ).toBeNull();
    expect(
      field(
        categorical({ categories: [{ label: 'l'.repeat(DISTRIBUTION_LABEL_MAX_LENGTH + 1), value: 1 }] }),
      ),
    ).toBe('categories.0.label');
    expect(field(categorical({ categories: [{ label: '', value: 1 }] }))).toBe('categories.0.label');
    // ラベルはNULと対になっていないサロゲートだけを拒み、ほかの文字はそのまま通す。
    for (const label of ['a\u0000b', 'a\ud800', '\udc00a'])
      expect(
        field(categorical({ categories: [{ label: 'ok', value: 1 }, { label, value: 2 }] })),
        JSON.stringify(label),
      ).toBe('categories.1.label');
    expect(field(categorical({ categories: [{ label: 'tab\tlabel \u{1f600}', value: 1 }] }))).toBeNull();
    expect(
      field(
        categorical({
          categories: [
            { label: 'ja', value: 1 },
            { label: 'ja', value: 2 },
          ],
        }),
      ),
    ).toBe('categories.1.label');
  });

  it('値は有限で0以上（0は通す）', () => {
    expect(field(categorical({ categories: [{ label: 'ja', value: 0 }] }))).toBeNull();
    expect(field(categorical({ categories: [{ label: 'ja', value: -0.5 }] }))).toBe(
      'categories.0.value',
    );
    expect(field(categorical({ categories: [{ label: 'ja', value: Number.NaN }] }))).toBe(
      'categories.0.value',
    );
    expect(field(histogram({ values: [1, Number.POSITIVE_INFINITY, 0] }))).toBe('values.1');
    expect(field(histogram({ values: [1, -1, 0] }))).toBe('values.1');
  });

  it('ヒストグラムは区間が1〜1000個で、edgesはvaluesより1つ多く、有限で狭義単調増加', () => {
    const bins = (count: number) => ({
      edges: Array.from({ length: count + 1 }, (_, index) => index),
      values: Array.from({ length: count }, () => 1),
    });
    expect(field(histogram(bins(1)))).toBeNull();
    expect(field(histogram(bins(DISTRIBUTION_MAX_BINS)))).toBeNull();
    expect(field(histogram(bins(DISTRIBUTION_MAX_BINS + 1)))).toBe('values');
    expect(field(histogram({ edges: [0], values: [] }))).toBe('values');
    expect(field(histogram({ edges: [0, 1, 2], values: [1, 2, 3] }))).toBe('edges');
    expect(field(histogram({ edges: [0, 1, 1, 2], values: [1, 2, 3] }))).toBe('edges.2');
    expect(field(histogram({ edges: [0, 2, 1, 3], values: [1, 2, 3] }))).toBe('edges.2');
    expect(field(histogram({ edges: [0, 1, Number.NaN, 3], values: [1, 2, 3] }))).toBe('edges.2');
  });

  it('違反は422 distribution_invalidで、何番目の項目のどの欄かを返す', () => {
    const error = thrownError(() =>
      assertDistributionInputsValid([categorical(), histogram({ edges: [0, 0], values: [1] })]),
    );
    expect(error).toMatchObject({
      status: 422,
      code: 'distribution_invalid',
      details: { index: 1, field: 'edges.1' },
    });
  });

  it('同じkeyとstepの項目が要求に2つあれば422 distribution_duplicate_item', () => {
    expect(() =>
      assertNoDuplicateDistributionItems([
        { key: 'a', step: 0 },
        { key: 'a', step: 1 },
        { key: 'b', step: 0 },
      ]),
    ).not.toThrow();
    expect(
      thrownError(() =>
        assertNoDuplicateDistributionItems([
          { key: 'a', step: 0 },
          { key: 'a', step: 0 },
        ]),
      ),
    ).toMatchObject({
      status: 422,
      code: 'distribution_duplicate_item',
      details: { index: 1, key: 'a', step: 0 },
    });
    // DatasetVersionはkeyだけで比べる。
    expect(
      thrownError(() => assertNoDuplicateDistributionItems([{ key: 'a' }, { key: 'a' }])),
    ).toMatchObject({ details: { index: 1, key: 'a', step: null } });
  });
});
