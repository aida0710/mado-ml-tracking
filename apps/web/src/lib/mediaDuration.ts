import { memoizePerIntlLocale } from '../i18n/intlFormatterCache';

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE;
// データセットの長さは数百〜数万時間になる。小数1桁（6分）まで読めれば、増え方を追うのに足りる。
const DURATION_FRACTION_DIGITS = 1;

type DurationUnit = 'hour' | 'minute' | 'second';

const unitFormatOf = (unit: DurationUnit) =>
  memoizePerIntlLocale(
    (intlLocale) =>
      new Intl.NumberFormat(intlLocale, {
        style: 'unit',
        unit,
        unitDisplay: 'short',
        maximumFractionDigits: DURATION_FRACTION_DIGITS,
      }),
  );
const getUnitFormats: Record<DurationUnit, ReturnType<typeof unitFormatOf>> = {
  hour: unitFormatOf('hour'),
  minute: unitFormatOf('minute'),
  second: unitFormatOf('second'),
};

/**
 * メディアの長さの合計（秒）を、今の表示言語で読める単位にする。1時間以上は時間（"1,234.5 時間"、
 * "1,234.5 hr"）、1時間未満は分、1分未満は秒。
 */
export function formatMediaDuration(seconds: number): string {
  if (seconds >= SECONDS_PER_HOUR) return getUnitFormats.hour().format(seconds / SECONDS_PER_HOUR);
  if (seconds >= SECONDS_PER_MINUTE) return getUnitFormats.minute().format(seconds / SECONDS_PER_MINUTE);
  return getUnitFormats.second().format(seconds);
}
