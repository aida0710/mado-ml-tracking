import {
  DISTRIBUTION_KEY_MAX_LENGTH,
  DISTRIBUTION_LABEL_MAX_LENGTH,
  DISTRIBUTION_MAX_BINS,
  DISTRIBUTION_MAX_CATEGORIES,
  DISTRIBUTION_UNIT_MAX_LENGTH,
} from '@mmt/contracts';
import { isStorableText, UNSTORABLE_TEXT_MESSAGE } from '../storableText.js';
import { distributionDuplicateItem, distributionInvalid } from './distributionErrors.js';
import {
  DISTRIBUTION_KEY_CHARACTERS_MESSAGE,
  hasAllowedDistributionKeyCharacters,
} from './distributionKeyCharacters.js';
import type { DistributionInputShape } from './distributionValidation.js';

/** 規則に合わない欄（`categories.3.label`など）と、その理由（英語）。 */
export interface DistributionInputViolation {
  field: string;
  message: string;
}

const violation = (field: string, message: string): DistributionInputViolation => ({
  field,
  message,
});

function keyViolation(key: string): DistributionInputViolation | null {
  if (key.length < 1 || key.length > DISTRIBUTION_KEY_MAX_LENGTH)
    return violation('key', `must be 1 to ${DISTRIBUTION_KEY_MAX_LENGTH} characters`);
  if (!hasAllowedDistributionKeyCharacters(key)) return violation('key', DISTRIBUTION_KEY_CHARACTERS_MESSAGE);
  return null;
}

function unitViolation(unit: string | null | undefined): DistributionInputViolation | null {
  if (unit === null || unit === undefined) return null;
  if (unit.length < 1 || unit.length > DISTRIBUTION_UNIT_MAX_LENGTH)
    return violation('unit', `must be 1 to ${DISTRIBUTION_UNIT_MAX_LENGTH} characters or null`);
  if (!isStorableText(unit)) return violation('unit', UNSTORABLE_TEXT_MESSAGE);
  return null;
}

/** 分布は量の内訳なので、割合と積み上げが常に定義できるよう負の値を受け付けない。 */
function amountViolation(value: number, field: string): DistributionInputViolation | null {
  if (!Number.isFinite(value) || value < 0)
    return violation(field, 'must be a finite number of 0 or more');
  return null;
}

function categoriesViolation(
  categories: readonly { label: string; value: number }[],
): DistributionInputViolation | null {
  if (categories.length < 1 || categories.length > DISTRIBUTION_MAX_CATEGORIES)
    return violation('categories', `must have 1 to ${DISTRIBUTION_MAX_CATEGORIES} categories`);
  const labels = new Set<string>();
  for (const [index, category] of categories.entries()) {
    const field = `categories.${index}`;
    if (category.label.length < 1 || category.label.length > DISTRIBUTION_LABEL_MAX_LENGTH)
      return violation(
        `${field}.label`,
        `must be 1 to ${DISTRIBUTION_LABEL_MAX_LENGTH} characters`,
      );
    // ラベルの制御文字の可否は設計が決めていないので、DBに保存できない文字だけを拒む。
    if (!isStorableText(category.label)) return violation(`${field}.label`, UNSTORABLE_TEXT_MESSAGE);
    if (labels.has(category.label)) return violation(`${field}.label`, 'labels must be unique');
    labels.add(category.label);
    const valueViolation = amountViolation(category.value, `${field}.value`);
    if (valueViolation) return valueViolation;
  }
  return null;
}

function histogramViolation(
  edges: readonly number[],
  values: readonly number[],
): DistributionInputViolation | null {
  if (values.length < 1 || values.length > DISTRIBUTION_MAX_BINS)
    return violation('values', `must have 1 to ${DISTRIBUTION_MAX_BINS} bins`);
  if (edges.length !== values.length + 1)
    return violation('edges', 'must have one more edge than values');
  for (const [index, edge] of edges.entries()) {
    if (!Number.isFinite(edge)) return violation(`edges.${index}`, 'must be a finite number');
    if (index > 0 && edge <= edges[index - 1]!)
      return violation(`edges.${index}`, 'edges must be strictly increasing');
  }
  for (const [index, value] of values.entries()) {
    const valueViolation = amountViolation(value, `values.${index}`);
    if (valueViolation) return valueViolation;
  }
  return null;
}

/** 1つの項目の最初の違反。規則に合えばnull。 */
export function findDistributionInputViolation(
  item: DistributionInputShape,
): DistributionInputViolation | null {
  const shared = keyViolation(item.key) ?? unitViolation(item.unit);
  if (shared) return shared;
  return item.kind === 'categorical'
    ? categoriesViolation(item.categories)
    : histogramViolation(item.edges, item.values);
}

/** どれかの項目が規則に合わなければ422 distribution_invalid。 */
export function assertDistributionInputsValid(items: readonly DistributionInputShape[]): void {
  for (const [index, item] of items.entries()) {
    const found = findDistributionInputViolation(item);
    if (found) throw distributionInvalid({ index, ...found });
  }
}

/**
 * 同じ記録先（Runならkeyとstep、DatasetVersionならkey）の項目が要求の中に2つあれば422
 * distribution_duplicate_item。どちらを残すかを決められないため。
 */
export function assertNoDuplicateDistributionItems(
  items: readonly { key: string; step?: number }[],
): void {
  const seen = new Set<string>();
  for (const [index, item] of items.entries()) {
    const identity = JSON.stringify([item.key, item.step ?? null]);
    if (seen.has(identity))
      throw distributionDuplicateItem({ index, key: item.key, step: item.step ?? null });
    seen.add(identity);
  }
}
