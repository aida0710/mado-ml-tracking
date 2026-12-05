import { useContext, type ReactNode } from 'react';
import { EmptyMessage, ErrorNotice as DesignSystemErrorNotice, LoadingMessage } from '@mado/design-system/react';
import { AuthContext } from '../hooks/useAuth';
import type { QueryState } from '../hooks/useQuery';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * 読み込みや操作の失敗（デザインシステムのErrorNotice）。`retry`を渡すと再試行のボタンを出す。
 * `retryLabel`でボタンの名前を、`detail`で失敗の後にできること（一覧へ戻るリンクなど）を変えられる。
 */
export function ErrorNotice({
  message,
  detail,
  retry,
  retryLabel,
}: {
  message: string | null;
  detail?: ReactNode;
  retry?: () => void;
  retryLabel?: string;
}) {
  useLocale();
  return (
    <DesignSystemErrorNotice
      message={message}
      detail={detail}
      retry={retry}
      retryLabel={retryLabel ?? text.retry}
    />
  );
}
export function Loading() {
  useLocale();
  return <LoadingMessage label={text.loading} />;
}
export function Empty({ children = text.empty }: { children?: ReactNode }) {
  useLocale();
  return <EmptyMessage>{children}</EmptyMessage>;
}
/**
 * 読み込みの結果を出す。失敗は種類でボタンを変える。セッション切れは［ログインし直す］、対象が無いときは
 * 読み直しても変わらないので［再試行］を出さず、`notFoundAction`（一覧へ戻るリンクなど）を出す。
 */
export function Resource<T>({
  query,
  notFoundAction,
  children,
}: {
  query: QueryState<T>;
  notFoundAction?: ReactNode;
  children: (value: T) => ReactNode;
}) {
  useLocale();
  // ログインの確認そのもの（AuthGate）はAuthContextの外で読むので、無いこともある。
  const auth = useContext(AuthContext);
  if (query.error && query.errorKind === 'unauthorized' && auth)
    return <ErrorNotice message={query.error} retry={auth.reload} retryLabel={text.signInAgain} />;
  if (query.error && query.errorKind === 'notFound')
    return <ErrorNotice message={query.error} detail={notFoundAction} />;
  if (query.error) return <ErrorNotice message={query.error} retry={query.reload} />;
  if (query.value === undefined) return query.loading ? <Loading /> : null;
  return <>{children(query.value)}</>;
}
