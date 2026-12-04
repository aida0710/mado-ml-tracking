import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LaunchersTable } from './LaunchersTable';
import { text } from '../../i18n/catalog';

describe('ランチャーの一覧', () => {
  it('まだ無いときは、空であることと、登録して起動するまでの次の一歩を出す', () => {
    const markup = renderToStaticMarkup(
      <LaunchersTable launchers={[]} onRotateToken={() => undefined} onRevoke={() => undefined} />,
    );
    expect(markup).toContain(text.noLaunchers);
    expect(markup).toContain(text.launchersEmptyNextStep);
    expect(markup).not.toContain('<table');
  });
});
