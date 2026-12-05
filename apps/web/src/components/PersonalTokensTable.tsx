import type { TokenSummary } from '@mmt/contracts';
import { ResponsiveTable } from './ResponsiveTable';
import { formatDate } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { serviceAccountsTextTemplates } from '../i18n/serviceAccounts';
import { formatList } from '../i18n/textJoining';

/**
 * ログイン中の利用者自身のtoken。全体設定 → アカウントとProjectの設定で同じ列にし、どのProjectで
 * 使えるかを必ず出す。projectIdの無いtokenは、APIで直接発行した、すべてのProjectで使えるもの。
 */
export function PersonalTokensTable({
  tokens,
  projectNames,
  empty,
  onRevoke,
}: {
  tokens: TokenSummary[];
  /** tokenのprojectIdからProject名を引く。名前が分からなければidを出す。 */
  projectNames: ReadonlyMap<string, string>;
  /** 行が無いときの文。 */
  empty?: string;
  onRevoke: (token: TokenSummary) => void;
}) {
  useLocale();
  return (
    <ResponsiveTable
      rows={tokens}
      rowKey={(token) => token.id}
      empty={empty}
      columns={[
        { key: 'name', priority: 'primary', header: text.name, render: (token) => token.name },
        {
          key: 'project',
          priority: 'primary',
          header: text.tokenUsableProject,
          render: (token) =>
            token.projectId ? (
              <span title={token.projectId}>
                {projectNames.get(token.projectId) ?? token.projectId}
              </span>
            ) : (
              text.tokenAllProjects
            ),
        },
        {
          key: 'scopes',
          priority: 'secondary',
          header: text.scopes,
          className: 'mono',
          render: (token) => formatList(token.scopes),
        },
        {
          key: 'expires',
          priority: 'secondary',
          header: text.expiry,
          render: (token) => (token.expiresAt ? formatDate(token.expiresAt) : text.noExpiry),
        },
        {
          key: 'lastUsed',
          priority: 'secondary',
          header: text.lastUsed,
          render: (token) => formatDate(token.lastUsedAt),
        },
        {
          key: 'revoke',
          priority: 'secondary',
          header: text.revoke,
          render: (token) => (
            <button
              className="button small danger"
              aria-label={serviceAccountsTextTemplates.revokeTokenFor(token.name)}
              onClick={() => onRevoke(token)}
            >
              {text.revoke}
            </button>
          ),
        },
      ]}
    />
  );
}
