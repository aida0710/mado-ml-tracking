import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ListFilterFold } from './ListFilters';

function renderFold({ folded, changedCount }: { folded: boolean; changedCount: number }) {
  return renderToStaticMarkup(
    <ListFilterFold label="状態・並び順" changedCount={changedCount} changedCountLabel="（2件を指定）" folded={folded}>
      <label className="toolbar-item">
        <span>状態</span>
        <select />
      </label>
    </ListFilterFold>,
  );
}

describe('帯の選択欄を畳むボタン', () => {
  it('広い画面では選択欄をそのまま帯に並べ、ボタンを出さない', () => {
    const html = renderFold({ folded: false, changedCount: 2 });
    expect(html).toBe('<label class="toolbar-item"><span>状態</span><select></select></label>');
  });

  it('畳むと選択欄を閉じたボタンの後ろに隠し、ボタンが選択欄を指す', () => {
    const html = renderFold({ folded: true, changedCount: 0 });
    const controlled = /aria-controls="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain(`<div id="${controlled}" class="list-filter-fold-choices" hidden="">`);
  });

  it('既定から変えた選択欄があれば、その数と読み上げの文をボタンに添える', () => {
    const html = renderFold({ folded: true, changedCount: 2 });
    expect(html).toContain('<span class="list-filter-fold-count" aria-hidden="true">2</span>');
    expect(html).toContain('<span class="sr-only">（2件を指定）</span>');
  });

  it('どれも既定なら数を出さない', () => {
    expect(renderFold({ folded: true, changedCount: 0 })).not.toContain('list-filter-fold-count');
  });
});
