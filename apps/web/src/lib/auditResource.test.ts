import { describe, expect, it } from 'vitest';
import { auditResourceView } from './auditResource';

const PROJECT_ID = '4e5d10e2-e399-4ca2-8ffe-c3dd423c2b2d';
const RUN_ID = '7be92394-7472-4380-8859-1c66ca4373cd';
const USER_ID = '0e991003-196e-4dd1-8e53-7131c71ade91';

describe('監査ログの対象', () => {
  it('名前の分かるProjectの中の対象は、種類と名前を出し、その画面へリンクする', () => {
    expect(
      auditResourceView(
        { resourceType: 'run', resourceId: RUN_ID, resourceName: '学習 1回目', projectId: PROJECT_ID },
        { linksAdminScreens: false },
      ),
    ).toEqual({ typeLabel: 'Run', name: '学習 1回目', path: `/projects/${PROJECT_ID}/runs/${RUN_ID}` });
  });

  it('名前の無い対象（消えたもの、ほかのProjectのもの）はリンクにしない', () => {
    expect(
      auditResourceView(
        { resourceType: 'run', resourceId: RUN_ID, resourceName: null, projectId: PROJECT_ID },
        { linksAdminScreens: true },
      ),
    ).toEqual({ typeLabel: 'Run', name: null, path: null });
  });

  it('全体管理の画面にある対象は、全体の監査ログでだけリンクにする', () => {
    const user = { resourceType: 'user', resourceId: USER_ID, resourceName: '田中', projectId: null };
    expect(auditResourceView(user, { linksAdminScreens: true }).path).toBe('/settings/users');
    expect(auditResourceView(user, { linksAdminScreens: false }).path).toBeNull();
  });

  it('IDそのものが名前の対象（保存先など）は、IDを名前として出す', () => {
    expect(
      auditResourceView(
        { resourceType: 'storage_backend', resourceId: 'archive-fs', resourceName: null, projectId: null },
        { linksAdminScreens: true },
      ),
    ).toEqual({ typeLabel: '保存先', name: 'archive-fs', path: '/settings/storage' });
  });

  it('画面に名前の無い種類は、元の種類の名前のまま出す', () => {
    expect(
      auditResourceView(
        { resourceType: 'new_kind', resourceId: null, resourceName: null, projectId: null },
        { linksAdminScreens: true },
      ),
    ).toEqual({ typeLabel: 'new_kind', name: null, path: null });
  });
});
