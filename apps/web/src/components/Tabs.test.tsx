import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Tabs } from './Tabs';

const render = (tabs: Parameters<typeof Tabs>[0]['tabs']) =>
  renderToStaticMarkup(<Tabs tabs={tabs} selected="logs" onSelect={() => {}} />);

describe('タブの件数', () => {
  it('件数を渡したタブは名前の横に件数を出し、0件のタブだけを空の見た目にする', () => {
    const html = render([
      { key: 'logs', label: 'Logs', count: 12 },
      { key: 'media', label: 'Media', count: 0 },
    ]);
    expect(html).toMatch(/class="tab active"[^>]*>Logs<span[^>]*class="tab-count"[^>]*>12<\/span>/);
    expect(html).toMatch(/class="tab tab-empty"[^>]*>Media<span[^>]*>0<\/span>/);
  });

  it('件数が届くまでは件数も空の見た目も出さない', () => {
    const html = render([{ key: 'logs', label: 'Logs' }]);
    expect(html).not.toContain('tab-count');
    expect(html).not.toContain('tab-empty');
    expect(html).not.toContain('aria-describedby');
  });

  it('件数は読み上げの名前に入れず、タブの説明として結び付ける', () => {
    const html = render([{ key: 'logs', label: 'Logs', count: 3 }]);
    const describedBy = html.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(describedBy).toBeDefined();
    expect(html).toContain(`id="${describedBy}" class="tab-count" aria-hidden="true"`);
  });
});
