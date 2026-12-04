import { DomainError } from './errors.js';

/**
 * 実験の名前はProjectの中で一意で、削除した（lifecycle_stageがdeletedの）実験も含む。
 */
export function duplicateExperimentName(): never {
  throw new DomainError({
    status: 409,
    code: 'already_exists',
    message: 'an experiment with the same name already exists (including deleted experiments); use the existing experiment or choose another name',
  });
}
