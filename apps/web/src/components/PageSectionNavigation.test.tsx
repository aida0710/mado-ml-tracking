import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PageWithSections, type PageSection, type PageSectionGroup } from './PageSectionNavigation';

const members: PageSection = { id: 'members', label: 'Members' };
const tokens: PageSection = { id: 'tokens', label: '自分のAPI token' };
const notifications: PageSection = { id: 'notifications', label: '通知' };

const renderGroups = (groups: PageSectionGroup[]) =>
  renderToStaticMarkup(
    <PageWithSections label="プロジェクト設定の目次" groups={groups}>
      <p>本文</p>
    </PageWithSections>,
  );

/** 目次の項目を、組の見出し（`[見出し]`）とリンク先（`#id`）の並びにする。 */
const navigationOutline = (html: string) =>
  [...html.matchAll(/class="page-sections-group-label">([^<]+)<|href="(#[^"]+)"/g)].map(
    ([, groupLabel, href]) => (groupLabel ? `[${groupLabel}]` : href),
  );

describe('節の目次', () => {
  it('組を渡すと、組の見出しの下にその組の節のリンクを並べる', () => {
    const html = renderGroups([
      { label: 'アクセス', sections: [members, tokens] },
      { label: '運用', sections: [notifications] },
    ]);
    expect(navigationOutline(html)).toEqual([
      '[アクセス]',
      '#members',
      '#tokens',
      '[運用]',
      '#notifications',
    ]);
  });

  it('組の見出しはリンクにせず、組の節の並びの読み上げの名前にする', () => {
    const html = renderGroups([{ label: 'アクセス', sections: [members] }]);
    const [, labelId] = html.match(/<span id="([^"]+)" class="page-sections-group-label">アクセス<\/span>/) ?? [];
    expect(labelId).toBeTruthy();
    expect(html).toContain(`<ul aria-labelledby="${labelId}">`);
  });

  it('組を渡さなければ、見出しを付けずに節のリンクだけを並べる', () => {
    const html = renderToStaticMarkup(
      <PageWithSections label="目次" sections={[members, tokens]}>
        <p>本文</p>
      </PageWithSections>,
    );
    expect(html).not.toContain('page-sections-group');
    expect(navigationOutline(html)).toEqual(['#members', '#tokens']);
  });

  it('最初は、先頭の組の先頭の節を今読んでいる節として示す', () => {
    const html = renderGroups([
      { label: 'アクセス', sections: [members] },
      { label: '運用', sections: [notifications] },
    ]);
    expect(html).toContain('<a href="#members" aria-current="location">');
    expect(html).toContain('<a href="#notifications">');
  });
});
