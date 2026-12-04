import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { TokenSummary } from '@mmt/contracts';
import { administrationApi } from '../api/administration';
import { useProject } from '../hooks/useProject';
import { useQuery, type QueryState } from '../hooks/useQuery';
import { ResponsiveTable, type ResponsiveTableColumn } from './ResponsiveTable';
import { Resource } from './Feedback';
import { ConfirmDialog } from './ConfirmDialog';
import { PersonalTokensTable } from './PersonalTokensTable';
import { ProjectTokenButton } from './ProjectTokenButton';
import { SETTINGS_SECTION_LABELS, settingsSectionPath } from '../layout/settingsSections';
import { formatDate } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { text, textTemplates } from '../i18n/catalog';
import { serviceAccountsTextTemplates } from '../i18n/serviceAccounts';
import { formatList, joinSentences } from '../i18n/textJoining';

/**
 * ログイン中の利用者の、このProjectで使えるtokenと、Project adminにはこのProjectに限ったすべての
 * token。自分のtokenは全体設定 → アカウントと同じ表（PersonalTokensTable）で出す。`projectTokens`は
 * Service Accountの欄と共有し、そこで発行したtokenがここにも出るようにする。
 */
export function ProjectTokens({ projectTokens }: { projectTokens: QueryState<TokenSummary[]> }) {
  useLocale();
  const { project, isProjectAdmin } = useProject();
  const personalTokens = useQuery({ key: 'personal-tokens', load: administrationApi.tokens });
  const [revokingToken, setRevokingToken] = useState<TokenSummary | null>(null);
  const reloadAll = () => {
    personalTokens.reload();
    if (isProjectAdmin) projectTokens.reload();
  };
  const revokeColumn: ResponsiveTableColumn<TokenSummary> = {
    key: 'revoke',
    priority: 'secondary',
    header: text.revoke,
    render: (item) => (
      <button
        className="button small danger"
        aria-label={serviceAccountsTextTemplates.revokeTokenFor(item.name)}
        onClick={() => setRevokingToken(item)}
      >
        {text.revoke}
      </button>
    ),
  };
  return (
    <>
      <section className="settings-section">
        <div className="section-heading">
          <h2>{text.personalTokens}</h2>
          <ProjectTokenButton label={text.issueProjectToken} onCreated={reloadAll} />
        </div>
        <p className="muted">
          {joinSentences([text.personalTokensScope, text.personalTokensElsewhere])}{' '}
          <Link to={settingsSectionPath('account')}>
            {text.globalSettings} → {SETTINGS_SECTION_LABELS.account}
          </Link>
        </p>
        <Resource query={personalTokens}>
          {(items) => (
            <PersonalTokensTable
              tokens={items.filter(
                (item) => item.projectId === project.id || item.projectId === null,
              )}
              projectNames={new Map([[project.id, project.name]])}
              empty={text.personalTokensEmptyHere}
              onRevoke={setRevokingToken}
            />
          )}
        </Resource>
      </section>
      {isProjectAdmin && (
        <section className="settings-section">
          <div className="section-heading">
            <h2>{text.projectTokens}</h2>
          </div>
          <p className="muted">{text.projectTokensDescription}</p>
          <Resource query={projectTokens}>
            {(items) => (
              <ResponsiveTable
                rows={items}
                rowKey={(item) => item.id}
                empty={text.projectTokensEmpty}
                columns={[...projectTokenColumns(), revokeColumn]}
              />
            )}
          </Resource>
        </section>
      )}
      {revokingToken && (
        <ConfirmDialog
          title={text.revokeToken}
          message={textTemplates.revokeTokenConfirm(revokingToken.name)}
          confirmLabel={text.revoke}
          destructive
          onClose={() => setRevokingToken(null)}
          onConfirm={() => administrationApi.revokeToken(revokingToken.id)}
          onConfirmed={() => {
            setRevokingToken(null);
            reloadAll();
          }}
        />
      )}
    </>
  );
}

/** Projectに限ったすべてのtoken（Project adminだけが見る）。持ち主を出す。 */
function projectTokenColumns(): ResponsiveTableColumn<TokenSummary>[] {
  return [
    {
      key: 'name',
      priority: 'primary',
      header: text.name,
      render: (item) => item.name,
    },
    {
      key: 'owner',
      priority: 'secondary',
      header: text.tokenOwner,
      render: (item) =>
        `${item.ownerName} (${
          item.ownerType === 'service_account'
            ? text.tokenOwnerServiceAccount
            : text.tokenOwnerUser
        })`,
    },
    {
      key: 'prefix',
      priority: 'secondary',
      header: text.tokenPrefix,
      className: 'mono',
      render: (item) => `${item.tokenPrefix}…`,
    },
    {
      key: 'scopes',
      priority: 'secondary',
      header: text.scopes,
      className: 'mono',
      render: (item) => formatList(item.scopes),
    },
    {
      key: 'expires',
      priority: 'primary',
      header: text.expiry,
      render: (item) => (item.expiresAt ? formatDate(item.expiresAt) : text.noExpiry),
    },
    {
      key: 'lastUsed',
      priority: 'secondary',
      header: text.lastUsed,
      render: (item) => formatDate(item.lastUsedAt),
    },
  ];
}
