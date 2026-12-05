import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { RunKind } from '@mmt/contracts';
import { RunToolbar } from './RunToolbar';
import { text, textTemplates } from '../../i18n/catalog';

const noop = () => {};

function renderToolbar(
  kinds: RunKind[],
  search: { searchText?: string; filterRejection?: string | null } = {},
  screen: { isPhone?: boolean; status?: string; sort?: string } = {},
) {
  return renderToStaticMarkup(
    <RunToolbar
      searchText={search.searchText ?? ''}
      filterRejection={search.filterRejection ?? null}
      status={screen.status ?? ''}
      kinds={kinds}
      sort={screen.sort ?? 'newest'}
      metricNames={[]}
      isPhone={screen.isPhone ?? false}
      onSearch={noop}
      onStatusChange={noop}
      onKindsChange={noop}
      onSortChange={noop}
    />,
  );
}

describe('Run一覧の実行種別の絞り込み', () => {
  it('保存ビューの実行種別を選択した状態で表示する', () => {
    expect(renderToolbar(['training'])).toMatch(/<option value="training" selected="">/);
  });

  it('APIで保存した複数の種別は1つの選択肢として残し、ほかの種別も選べる', () => {
    const html = renderToolbar(['inference', 'evaluation']);
    expect(html).toMatch(/<option value="inference,evaluation" selected="">[^<]*<\/option>/);
    expect(html).toContain('<option value="training">');
  });
});

describe('検索式の失敗の案内', () => {
  it('APIが断った検索式の理由を、再試行のボタンなしで検索欄の下に出す', () => {
    const html = renderToolbar([], {
      searchText: 'params.learning_rate > 0.1',
      filterRejection: 'params.learning_rateは文字列として比べるので…',
    });
    expect(html).toContain('params.learning_rateは文字列として比べるので…');
    expect(html).toContain('aria-invalid="true"');
    expect(html).not.toContain('再試行');
  });

  it('metrics. を付け忘れた比較を名前で探したときは、直した式を示す', () => {
    const html = renderToolbar([], { searchText: 'loss < 0.2' });
    expect(html).toContain('metrics.loss &lt; 0.2');
    expect(html).toContain('この式で検索');
  });
});

describe('Run一覧の絞り込みの帯', () => {
  it('検索欄と状態・実行種別・並び順を、名前の付いた1つの検索の帯にまとめる', () => {
    const html = renderToolbar([]);
    expect(html).toMatch(/<div class="toolbar run-filter-bar" role="search" aria-label="Runの絞り込み">/);
    expect(html).toContain('<option value="newest" selected="">');
  });
});

describe('スマートフォンのRun一覧の絞り込みの帯', () => {
  it('状態・実行種別・並び順を閉じたボタンに畳み、広い画面では畳まない', () => {
    const folded = renderToolbar([], {}, { isPhone: true });
    expect(folded).toContain('aria-expanded="false"');
    expect(folded).toContain(`<span>${text.runListChoices}</span>`);
    expect(renderToolbar([])).not.toContain('list-filter-fold');
  });

  it('既定から変えた欄の数をボタンに添える', () => {
    const html = renderToolbar(['training'], {}, { isPhone: true, status: 'failed', sort: 'oldest' });
    expect(html).toContain('<span class="list-filter-fold-count" aria-hidden="true">3</span>');
    expect(html).toContain(textTemplates.changedRunListChoices(3));
  });
});
