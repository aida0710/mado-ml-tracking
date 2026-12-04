import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { User } from '@mmt/contracts';
import { AuthContext } from '../hooks/useAuth';
import type { QueryErrorKind, QueryState } from '../hooks/useQuery';
import { Resource } from './Feedback';

function renderFailedResource(errorKind: QueryErrorKind | undefined) {
  const query: QueryState<string> = {
    value: undefined,
    loading: false,
    error: 'APIの文',
    errorKind,
    reload: () => undefined,
  };
  return renderToStaticMarkup(
    <AuthContext.Provider value={{ user: {} as User, reload: () => undefined }}>
      <Resource query={query} notFoundAction={<a href="/list">Runの一覧へ戻る</a>}>
        {(value) => value}
      </Resource>
    </AuthContext.Provider>,
  );
}

describe('読み込みに失敗したときのボタン', () => {
  it('読み直せば直るかもしれない失敗には［再試行］を出す', () => {
    const html = renderFailedResource(undefined);
    expect(html).toContain('APIの文');
    expect(html).toContain('再試行');
    expect(html).not.toContain('一覧へ戻る');
  });

  it('セッションが切れたときは［再試行］の代わりに［ログインし直す］を出す', () => {
    const html = renderFailedResource('unauthorized');
    expect(html).toContain('ログインし直す');
    expect(html).not.toContain('再試行');
  });

  it('対象が無いときは［再試行］を出さず、一覧へ戻るリンクを出す', () => {
    const html = renderFailedResource('notFound');
    expect(html).toContain('<a href="/list">Runの一覧へ戻る</a>');
    expect(html).not.toContain('<button');
  });
});
