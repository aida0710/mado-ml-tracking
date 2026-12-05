import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ComputerDetailsHeader } from './ComputerDetailsHeader';
import { ownedSiteDetails } from '../../tests/fixtures/siteComputers';

const renderHeader = ({
  enabled = true,
  user = { id: 'alice', isAdmin: false },
}: { enabled?: boolean; user?: { id: string; isAdmin: boolean } } = {}) =>
  renderToStaticMarkup(
    <ComputerDetailsHeader
      target={{ ...ownedSiteDetails, enabled }}
      user={user}
      pending={false}
      onEdit={() => undefined}
      onToggleEnabled={() => undefined}
    />,
  );

describe('コンピュータの詳細の見出し', () => {
  it('所有者には編集と、危険な操作の色の［無効にする］を出す', () => {
    const html = renderHeader();
    expect(html).toContain(`data-testid="target-edit-${ownedSiteDetails.id}"`);
    expect(html).toMatch(/class="button small danger"[^>]*data-testid="target-toggle-/);
    expect(html).toContain('無効にする');
  });

  it('無効のコンピュータを有効にするボタンは、ふつうの色にする', () => {
    const html = renderHeader({ enabled: false });
    expect(html).toMatch(/class="button small"[^>]*data-testid="target-toggle-/);
    expect(html).toContain('有効にする');
  });

  it('管理できない人には、名前だけを出して操作を置かない', () => {
    const html = renderHeader({ user: { id: 'bob', isAdmin: false } });
    expect(html).toContain(ownedSiteDetails.name);
    expect(html).not.toContain('data-testid="target-edit-');
    expect(html).not.toContain('data-testid="target-toggle-');
  });
});
