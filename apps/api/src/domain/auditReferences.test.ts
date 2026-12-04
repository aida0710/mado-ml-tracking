import { describe, expect, it } from 'vitest';
import {
  collectAuditReferenceIds,
  withAuditReferenceNames,
  type StoredAuditEvent,
} from './auditReferences.js';

const TOKEN_ID = '11111111-2222-4333-8444-555555555555';
const USER_ID = 'AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE';
const TARGET_ID = '99999999-8888-4777-8666-555555555555';

function storedEvent(overrides: Partial<StoredAuditEvent>): StoredAuditEvent {
  return {
    id: '00000000-0000-4000-8000-000000000001',
    occurredAt: '2026-12-01T00:00:00.000Z',
    actorType: 'user',
    actorUserId: null,
    actorName: null,
    actorTokenId: null,
    action: 'token.create',
    outcome: 'success',
    resourceType: 'api_token',
    resourceId: TOKEN_ID,
    projectId: null,
    projectName: null,
    details: {},
    ipAddress: null,
    userAgent: null,
    ...overrides,
  };
}

describe('監査ログが指すIDの名前', () => {
  it('対象のIDと、detailsの入れ子の値にあるUUIDだけを、小文字にして重ねずに集める', () => {
    const ids = collectAuditReferenceIds([
      storedEvent({ details: { ownerUserId: USER_ID, scopes: ['read'], name: 'CI' } }),
      storedEvent({
        resourceType: 'storage_backend',
        resourceId: 'filesystem',
        details: { config: { targetIds: [TARGET_ID, TOKEN_ID] } },
      }),
    ]);
    expect(ids.sort()).toEqual([TOKEN_ID, USER_ID.toLowerCase(), TARGET_ID].sort());
  });

  it('名前が分かったIDだけを、detailsに書かれたままのIDで引けるように付ける', () => {
    const names = new Map([
      [TOKEN_ID, 'CI token'],
      [USER_ID.toLowerCase(), '田中'],
    ]);
    const named = withAuditReferenceNames(
      storedEvent({ details: { ownerUserId: USER_ID, targetId: TARGET_ID } }),
      names,
    );
    expect(named.resourceName).toBe('CI token');
    expect(named.detailNames).toEqual({ [USER_ID]: '田中' });
  });

  it('対象のIDがUUIDでない（保存先の名前など）ときは、対象の名前をnullにする', () => {
    const named = withAuditReferenceNames(
      storedEvent({ resourceType: 'storage_backend', resourceId: 'filesystem' }),
      new Map([['filesystem', 'ignored']]),
    );
    expect(named.resourceName).toBeNull();
  });
});
