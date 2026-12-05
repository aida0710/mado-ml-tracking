import { describe, expect, it } from 'vitest';
import { auditPeriodBounds } from './auditPeriod';

describe('監査ログの期間', () => {
  it('始めの日はその日の0時から、終わりの日はその翌日の0時の前までにする', () => {
    expect(auditPeriodBounds({ fromDate: '2026-12-01', toDate: '2026-12-04' })).toEqual({
      occurredFrom: new Date(2026, 11, 1).toISOString(),
      occurredTo: new Date(2026, 11, 5).toISOString(),
    });
  });

  it('月末と年末の終わりの日は、翌月と翌年の1日の0時までにする', () => {
    expect(auditPeriodBounds({ toDate: '2026-12-31' }).occurredTo).toBe(
      new Date(2027, 0, 1).toISOString(),
    );
    expect(auditPeriodBounds({ toDate: '2026-02-28' }).occurredTo).toBe(
      new Date(2026, 2, 1).toISOString(),
    );
  });

  it('空や形の違う日付は、その側の期間を付けない', () => {
    expect(auditPeriodBounds({ fromDate: '', toDate: '12/04' })).toEqual({
      occurredFrom: undefined,
      occurredTo: undefined,
    });
  });
});
