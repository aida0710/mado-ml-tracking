import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditApi } from './audit';

afterEach(() => vi.unstubAllGlobals());

function stubEmptyPages(nextCursor: string | null = null) {
  // Responseの本文は1回しか読めないので、呼ぶたびに別のResponseを作る。
  const fetch = vi
    .fn()
    .mockImplementation(
      async () => new Response(JSON.stringify({ items: [], nextCursor }), { status: 200 }),
    );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

describe('監査ログの取得', () => {
  it('Projectのログは、指定した件数とcursorで読み、次ページのcursorを返す', async () => {
    const fetch = stubEmptyPages('older');
    const page = await auditApi.projectEvents('project', { limit: 10, cursor: 'last-event' });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      '/api/projects/project/audit-events?limit=10&cursor=last-event',
    );
    expect(page).toEqual({ items: [], nextCursor: 'older' });
  });

  it('全体のログは、Project・操作・操作者・結果・ログインを隠す条件をAPIへ渡す', async () => {
    const fetch = stubEmptyPages();
    await auditApi.globalEvents({
      limit: 50,
      cursor: 'last-event',
      filter: {
        projectId: 'project',
        action: 'token.create',
        actor: '  tanaka ',
        outcome: 'denied',
        hideSignIns: true,
      },
    });
    expect(fetch.mock.calls[0]?.[0]).toBe(
      '/api/audit-events?limit=50&projectId=project&action=token.create&actor=tanaka&outcome=denied&hideSignIns=true&cursor=last-event',
    );
  });

  it('期間の日付は、始めの日の0時と終わりの日の翌日の0時の時刻にして渡す', async () => {
    const fetch = stubEmptyPages();
    await auditApi.globalEvents({ limit: 50, filter: { fromDate: '2026-12-01', toDate: '2026-12-04' } });
    const query = new URL(String(fetch.mock.calls[0]?.[0]), 'http://localhost').searchParams;
    expect(query.get('occurredFrom')).toBe(new Date(2026, 11, 1).toISOString());
    expect(query.get('occurredTo')).toBe(new Date(2026, 11, 5).toISOString());
  });

  it('Projectのログには、全体のログのProjectの条件を渡さない', async () => {
    const fetch = stubEmptyPages();
    await auditApi.projectEvents('project', {
      limit: 10,
      filter: { projectId: 'other', hideSignIns: false },
    });
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/projects/project/audit-events?limit=10');
  });

  it('nextCursorが欠けた応答は最終ページとして扱わずエラーにする', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [] }), { status: 200 })),
    );
    await expect(auditApi.projectEvents('project', { limit: 10 })).rejects.toThrow();
  });
});
