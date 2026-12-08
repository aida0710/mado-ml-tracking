import type { DatasetVersion, DatasetVersionStatisticsUpdate } from '@mmt/contracts';
import { text } from '../i18n/catalog';
import { getFieldValue, type FormValues } from './formValues';

const SECONDS_PER_HOUR = 60 * 60;
// 欄に出す時間の小数の桁。1秒は約0.0003時間なので、秒まで戻せる桁を残す。
const HOUR_FIELD_FRACTION_DIGITS = 6;
// 時間で入れた長さを秒にしたときの浮動小数の端数（1.1時間→3960.0000000000005秒）を、ミリ秒で丸めて落とす。
const MILLISECONDS_PER_SECOND = 1000;

/** ダイアログの欄。合計サイズはバイト、長さの合計は時間で入れる。 */
export interface DatasetVersionStatisticsFieldValues {
  fileCount: string;
  totalSize: string;
  durationHours: string;
}

/** 欄の初めの値。分からない数は空欄。 */
export function datasetVersionStatisticsFieldValues(
  version: Pick<DatasetVersion, 'fileCount' | 'totalSize' | 'durationSeconds'>,
): DatasetVersionStatisticsFieldValues {
  return {
    fileCount: version.fileCount === null ? '' : String(version.fileCount),
    totalSize: version.totalSize === null ? '' : String(version.totalSize),
    durationHours:
      version.durationSeconds === null
        ? ''
        : String(Number((version.durationSeconds / SECONDS_PER_HOUR).toFixed(HOUR_FIELD_FRACTION_DIGITS))),
  };
}

/**
 * PATCH .../statisticsの本文。開いたときから書き換えた欄だけを送り、触っていない数は変えない
 * （一覧を持つバージョンの数や、時間に直して丸めた長さを送り直さないため）。空欄はnull（分からない）。
 */
export function datasetVersionStatisticsUpdate(
  values: FormValues,
  initial: DatasetVersionStatisticsFieldValues,
): DatasetVersionStatisticsUpdate {
  const update: DatasetVersionStatisticsUpdate = {};
  const changed = (name: keyof DatasetVersionStatisticsFieldValues) =>
    name in values && getFieldValue(values, name).trim() !== initial[name];
  if (changed('fileCount')) update.fileCount = parseNonNegative(getFieldValue(values, 'fileCount'));
  if (changed('totalSize')) update.totalSize = parseNonNegative(getFieldValue(values, 'totalSize'));
  if (changed('durationHours')) {
    const hours = parseNonNegative(getFieldValue(values, 'durationHours'));
    update.durationSeconds =
      hours === null
        ? null
        : Math.round(hours * SECONDS_PER_HOUR * MILLISECONDS_PER_SECOND) / MILLISECONDS_PER_SECOND;
  }
  return update;
}

function parseNonNegative(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(text.datasetStatisticsNumberError);
  return parsed;
}
