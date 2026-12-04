import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessGrantActions } from './AccessGrantActions';
import { projectAccessTextTemplates } from '../i18n/projectAccess';

const render = (name: string) =>
  renderToStaticMarkup(
    <AccessGrantActions
      isLastAdmin={false}
      editAriaLabel={projectAccessTextTemplates.editMemberFor(name)}
      removeAriaLabel={projectAccessTextTemplates.removeMemberFor(name)}
      onEdit={() => undefined}
      onRemove={() => undefined}
    />,
  );

describe('メンバーとgroupの行の操作', () => {
  it('どの行も同じ［変更］［外す］は、読み上げの名前に対象の名前と見える文字を入れる', () => {
    const html = render('研究者B');
    expect(html).toContain('aria-label="メンバー「研究者B」を変更">変更</button>');
    expect(html).toContain('aria-label="メンバー「研究者B」を外す">外す</button>');
    expect(render('研究者C')).not.toContain('研究者B');
  });
});
