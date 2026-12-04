import { describe, expect, it } from 'vitest';
import { auditDetailEntries } from './auditEventDetails';
import { formatDate } from './format';

const USER_ID = '0e991003-196e-4dd1-8e53-7131c71ade91';
const MISSING_ID = 'd145aaaa-1111-4222-8333-444455556666';

describe('監査ログの詳細', () => {
  it('項目名を言葉にし、IDを今の名前に置き換えて、置き換えたIDを残す', () => {
    const [user] = auditDetailEntries({
      details: { ownerUserId: USER_ID },
      detailNames: { [USER_ID]: '田中' },
    });
    expect(user).toEqual({ key: 'ownerUserId', label: '所有者', value: '田中', ids: [USER_ID] });
  });

  it('配列は1つずつ読める形にし、真偽はことばに、空の値は「—」にする', () => {
    const entries = auditDetailEntries({
      details: { scopes: ['read', 'runs:write'], enabled: true, previousRole: null },
      detailNames: {},
    });
    expect(entries.map((entry) => entry.value)).toEqual(['read, runs:write', 'はい', '—']);
  });

  it('時刻は画面のほかの日時と同じ形で出す', () => {
    const [expiresAt] = auditDetailEntries({
      details: { expiresAt: '2026-12-04T15:43:28.893Z' },
      detailNames: {},
    });
    expect(expiresAt!.value).toBe(formatDate('2026-12-04T15:43:28.893Z'));
  });

  it('名前の無い項目名と、名前の分からないIDは元のまま出す', () => {
    expect(
      auditDetailEntries({ details: { newField: MISSING_ID }, detailNames: {} }),
    ).toEqual([{ key: 'newField', label: 'newField', value: MISSING_ID, ids: [] }]);
  });
});
