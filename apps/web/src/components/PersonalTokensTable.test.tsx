import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TokenSummary } from '@mmt/contracts';
import { PersonalTokensTable } from './PersonalTokensTable';

const PROJECT_ID = '00000000-0000-4000-8000-000000000101';

const token = (overrides: Partial<TokenSummary>): TokenSummary => ({
  id: '00000000-0000-4000-8000-00000000ee01',
  name: 'laptop-sdk',
  kind: 'personal',
  projectId: PROJECT_ID,
  scopes: ['read', 'runs:write'],
  expiresAt: null,
  lastUsedAt: null,
  createdAt: '2026-12-01T00:00:00Z',
  ownerType: 'user',
  ownerId: 'user-1',
  ownerName: '研究者A',
  tokenPrefix: 'mado_mt_abc',
  ...overrides,
});

const render = (tokens: TokenSummary[], projectNames = new Map([[PROJECT_ID, '音声認識']])) =>
  renderToStaticMarkup(
    <PersonalTokensTable
      tokens={tokens}
      projectNames={projectNames}
      empty="このProjectで使える自分のtokenはまだありません。"
      onRevoke={() => {}}
    />,
  );

describe('自分のAPI tokenの表', () => {
  it('tokenの使えるProjectを名前で出し、idはtitleに残す', () => {
    const html = render([token({})]);
    expect(html).toContain('使えるProject');
    expect(html).toContain(`<span title="${PROJECT_ID}">音声認識</span>`);
  });

  it('名前の分からないProjectは、idをそのまま出す', () => {
    expect(render([token({})], new Map())).toContain(`>${PROJECT_ID}</span>`);
  });

  it('Projectに限らないtokenは「すべてのProject」と出す', () => {
    expect(render([token({ projectId: null })])).toContain('すべてのProject');
  });

  it('失効のボタンは、見える文字のまま、読み上げではどのtokenのものかを名前で示す', () => {
    const html = render([token({}), token({ id: 'other', name: 'admin-script' })]);
    expect(html).toContain('aria-label="「laptop-sdk」を失効"');
    expect(html).toContain('aria-label="「admin-script」を失効"');
  });

  it('tokenが無ければ、渡した空の文を出す', () => {
    expect(render([])).toContain('このProjectで使える自分のtokenはまだありません。');
  });
});
