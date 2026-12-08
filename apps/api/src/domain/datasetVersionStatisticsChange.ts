import type { DatasetVersionStatisticsUpdate } from '@mmt/contracts';
import { DomainError } from './errors.js';

/** バージョンに記録した数。nullは分からないこと。 */
export interface DatasetVersionStatistics {
  fileCount: number | null;
  totalSize: number | null;
  durationSeconds: number | null;
}

const STATISTICS_KEYS = ['fileCount', 'totalSize', 'durationSeconds'] as const;
const COUNT_KEYS = ['fileCount', 'totalSize'] as const;

/** 要求のうち、今の値と違う項目。省いた項目（undefined）は変えない。nullは消す。 */
export function changedStatistics(
  current: DatasetVersionStatistics,
  requested: DatasetVersionStatisticsUpdate,
): Partial<DatasetVersionStatistics> {
  const changed: Partial<DatasetVersionStatistics> = {};
  for (const key of STATISTICS_KEYS) {
    const value = requested[key];
    if (value !== undefined && value !== current[key]) changed[key] = value;
  }
  return changed;
}

/**
 * ファイルの一覧を持つバージョンのファイル数と合計バイト数は一覧から計算した値なので、変えられない。
 * 今と同じ値を送るのは構わない（changedStatisticsが落とす）。
 */
export function assertCountsChangeable(
  version: { hasFileList: boolean },
  change: Partial<DatasetVersionStatistics>,
): void {
  if (!version.hasFileList) return;
  const fields = COUNT_KEYS.filter((key) => key in change);
  if (fields.length > 0)
    throw new DomainError({
      status: 409,
      code: 'dataset_version_counts_fixed',
      message: `${fields.join(' and ')} of a dataset version with a file list are computed from the list and cannot be changed`,
      details: { fields },
    });
}
