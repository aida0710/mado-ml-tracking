import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RegistryLayout } from './RegistryLayout';

const render = (isListEmpty: boolean) =>
  renderToStaticMarkup(
    <RegistryLayout list={<p>一覧</p>} isListEmpty={isListEmpty}>
      <p>一覧から項目を選択してください</p>
    </RegistryLayout>,
  );

describe('一覧と詳細の配置', () => {
  it('一覧に項目があれば、一覧の横に詳細の欄を出す', () => {
    const html = render(false);
    expect(html).toContain('registry-detail');
    expect(html).toContain('一覧から項目を選択してください');
  });

  it('一覧が空なら詳細の欄を出さず、選ぶように促す文も出さない', () => {
    const html = render(true);
    expect(html).toContain('一覧');
    expect(html).not.toContain('registry-detail');
    expect(html).not.toContain('一覧から項目を選択してください');
  });
});
