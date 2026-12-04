import type { AuditEvent } from '@mmt/contracts';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { AuditEventsTable } from './AuditEventsTable';

const PROJECT_ID = '4e5d10e2-e399-4ca2-8ffe-c3dd423c2b2d';
const TOKEN_ID = '755dbe17-4c85-4a88-a4b6-63b390e3be0e';

const tokenEvent: AuditEvent = {
  id: '00000000-0000-4000-8000-000000000001',
  occurredAt: '2026-12-04T14:43:00.000Z',
  actorType: 'user',
  actorUserId: null,
  actorName: 'admin',
  actorTokenId: null,
  action: 'token.create',
  outcome: 'success',
  resourceType: 'api_token',
  resourceId: TOKEN_ID,
  resourceName: 'laptop-sdk',
  projectId: PROJECT_ID,
  projectName: '音声モデル実験',
  details: { name: 'laptop-sdk' },
  detailNames: {},
  ipAddress: null,
  userAgent: null,
};

function renderTable(events: AuditEvent[]) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <AuditEventsTable events={events} empty="空" isGlobal />
    </MemoryRouter>,
  );
}

describe('監査ログの表', () => {
  it('対象は種類と名前で出し、IDは見出しのtitleにだけ置く', () => {
    const markup = renderTable([tokenEvent]);
    expect(markup).toContain('API token');
    expect(markup).toContain(`title="${TOKEN_ID}">laptop-sdk</span>`);
    expect(markup).not.toContain(`api_token/${TOKEN_ID}`);
  });

  it('名前の分かるProjectの中の対象は、その画面へのリンクにする', () => {
    const runId = '7be92394-7472-4380-8859-1c66ca4373cd';
    const markup = renderTable([
      { ...tokenEvent, resourceType: 'run', resourceId: runId, resourceName: '学習 1回目' },
    ]);
    expect(markup).toContain(`href="/projects/${PROJECT_ID}/runs/${runId}"`);
  });

  it('名前の無い対象は、リンクにせずIDの先頭だけを出す', () => {
    const markup = renderTable([{ ...tokenEvent, resourceName: null }]);
    expect(markup).toContain('755dbe17…');
    expect(markup).not.toContain('<a ');
  });
});
