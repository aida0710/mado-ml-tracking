import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RegistryLayout } from './RegistryLayout';

const render = (isDetailOpen: boolean) =>
  renderToStaticMarkup(
    <RegistryLayout
      list={<p>一覧の中身</p>}
      isDetailOpen={isDetailOpen}
      backLabel="Datasetsの一覧へ戻る"
      onBack={() => undefined}
    >
      <p>詳細の中身</p>
    </RegistryLayout>,
  );

describe('一覧と詳細の切り替え', () => {
  it('何も開いていなければ一覧だけを出す', () => {
    const html = render(false);
    expect(html).toContain('<section class="registry-list">');
    expect(html).not.toContain('詳細の中身');
    expect(html).not.toContain('Datasetsの一覧へ戻る');
  });

  it('項目を開いたら詳細と一覧へ戻るボタンを出し、一覧は隠して残す', () => {
    const html = render(true);
    expect(html).toContain('<section class="registry-list" hidden="">');
    expect(html).toContain('詳細の中身');
    expect(html).toContain('Datasetsの一覧へ戻る');
  });
});
