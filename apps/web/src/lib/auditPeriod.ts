// 日付の入力（<input type="date">）の値。ブラウザの時間帯の、その日を表す。
const DATE_INPUT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function localMidnight(dateInput: string | undefined, dayOffset: number): string | undefined {
  const match = dateInput ? DATE_INPUT_PATTERN.exec(dateInput) : null;
  if (!match) return undefined;
  const [, year, month, day] = match.map(Number);
  // Dateが月末や夏時間の切り替えをまたぐ日の繰り上がりを扱う（24時間を足すと夏時間の日にずれる）。
  return new Date(year!, month! - 1, day! + dayOffset).toISOString();
}

/**
 * 画面の期間（始めの日と終わりの日。どちらもその日を含む）を、APIの期間（`occurredFrom`を含み
 * `occurredTo`を含まない時刻）にする。終わりの日は、その翌日の0時までにする。
 */
export function auditPeriodBounds({
  fromDate,
  toDate,
}: {
  fromDate?: string;
  toDate?: string;
}): { occurredFrom?: string; occurredTo?: string } {
  return { occurredFrom: localMidnight(fromDate, 0), occurredTo: localMidnight(toDate, 1) };
}
