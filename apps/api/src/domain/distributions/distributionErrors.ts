import type { ApiErrorDetails } from '@mmt/contracts';
import { DomainError, type DomainErrorStatus } from '../errors.js';

/** 分布のAPIだけが返す理由。docs/api-contract.mdの「分布」に載せている。 */
type DistributionErrorCode =
  | 'distribution_invalid'
  | 'distribution_duplicate_item'
  | 'distribution_conflict'
  | 'distribution_not_additive';

function distributionError(init: {
  status: DomainErrorStatus;
  code: DistributionErrorCode;
  message: string;
  details?: ApiErrorDetails;
}): DomainError {
  return new DomainError(init);
}

/** 要求の`index`番目の項目の`field`が規則に合わない。 */
export function distributionInvalid(violation: {
  index: number;
  field: string;
  message: string;
}): DomainError {
  return distributionError({
    status: 422,
    code: 'distribution_invalid',
    message: `items.${violation.index}.${violation.field}: ${violation.message}`,
    details: { index: violation.index, field: violation.field },
  });
}

/** 同じ要求の中に、同じ記録先（Runならkeyとstep、DatasetVersionならkey）の項目が2つある。 */
export function distributionDuplicateItem(duplicate: {
  index: number;
  key: string;
  step: number | null;
}): DomainError {
  return distributionError({
    status: 422,
    code: 'distribution_duplicate_item',
    message: 'items with the same key (and step) are duplicated in the request',
    details: duplicate,
  });
}

/** 同じ記録先に、違う内容（kind・valueType・unit・content）が記録済み。 */
export function distributionConflict(recorded: { key: string; step: number | null }): DomainError {
  return distributionError({
    status: 409,
    code: 'distribution_conflict',
    message: 'a distribution with different content is already recorded for this key (and step)',
    details: recorded,
  });
}

/** 評価値（valueType: score）は足し合わせても意味が無い。 */
export function distributionNotAdditive(): DomainError {
  return distributionError({
    status: 422,
    code: 'distribution_not_additive',
    message: 'score distributions cannot be summed; use combine mean or none',
  });
}
