import { useState } from 'react';
import type { AdminUser, AdminUserQuery } from '@mmt/contracts';
import { Plus, RefreshCw } from 'lucide-react';
import { adminUsersApi } from '../../api/adminUsers';
import { authApi } from '../../api/auth';
import { useAdminUsers } from '../../hooks/useAdminUsers';
import { useAuth } from '../../hooks/useAuth';
import { useQuery } from '../../hooks/useQuery';
import { useSettledValue } from '../../hooks/useSettledValue';
import { findLastActiveGlobalAdminId } from '../../lib/globalAdminGuard';
import { ConfirmDialog } from '../ConfirmDialog';
import { Dialog } from '../Dialog';
import { Resource } from '../Feedback';
import { ListFilterBar, ListFilterSearch, ListFilterSelect } from '../ListFilters';
import { SettingsPageHeader } from '../SettingsPageHeader';
import { LocalUserDialog } from './LocalUserDialog';
import { TemporaryPasswordNotice } from './TemporaryPasswordNotice';
import { UsersTable, type UserAction } from './UsersTable';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';

// 名前やメールアドレスの入力が止まってから検索するまでの間。打ち終わる前に毎回問い合わせない。
const SEARCH_SETTLE_MS = 300;

interface PendingAction {
  user: AdminUser;
  action: UserAction;
}

// 操作ごとの確認の中身（タイトル、メッセージ、ボタン、呼ぶAPI）。自分自身への操作はその旨を
// 書く。管理者がその場でログアウトしたり、全体管理を失ったりするため。
function confirmation({ user, action }: PendingAction, isSelf: boolean) {
  const name = user.displayName;
  switch (action) {
    case 'disable':
      return {
        title: text.userDisableTitle,
        message: isSelf
          ? textTemplates.userDisableSelfConfirm(name)
          : textTemplates.userDisableConfirm(name),
        confirmLabel: text.userDisable,
        destructive: true,
        run: () => adminUsersApi.update(user.id, { status: 'disabled' }),
      };
    case 'enable':
      return {
        title: text.userEnableTitle,
        message: textTemplates.userEnableConfirm(name),
        confirmLabel: text.userEnable,
        destructive: false,
        run: () => adminUsersApi.update(user.id, { status: 'active' }),
      };
    case 'makeAdmin':
      return {
        title: text.userMakeAdminTitle,
        message: textTemplates.userMakeAdminConfirm(name),
        confirmLabel: text.userMakeAdmin,
        destructive: false,
        run: () => adminUsersApi.update(user.id, { isAdmin: true }),
      };
    case 'removeAdmin':
      return {
        title: text.userRemoveAdminTitle,
        message: isSelf
          ? textTemplates.userRemoveAdminSelfConfirm(name)
          : textTemplates.userRemoveAdminConfirm(name),
        confirmLabel: text.userRemoveAdmin,
        destructive: true,
        run: () => adminUsersApi.update(user.id, { isAdmin: false }),
      };
    case 'resetPassword':
      return {
        title: text.userResetPasswordTitle,
        message: textTemplates.userResetPasswordConfirm(name),
        confirmLabel: text.userResetPassword,
        destructive: true,
        run: () => adminUsersApi.resetPassword(user.id),
      };
  }
}

/** 全体管理の「ユーザー」。検索、ローカルアカウントの作成、無効化、パスワードの再設定。 */
export function UsersPanel() {
  useLocale();
  const { user: signedInUser } = useAuth();
  const { users, filter, setFilter } = useAdminUsers();
  // 絞り込まずに読む。一覧をどう絞り込んでも、最後の全体管理者が分かるようにするため。
  const activePeople = useQuery({ key: 'admin-users:active-people', load: (signal) =>
    adminUsersApi.list({ status: 'active', kind: 'human' }, signal),
  });
  const authConfig = useQuery({ key: 'auth-config', load: authApi.config });
  // 設定を読むまでは、IdPが決める側として扱う。APIが422で拒む操作を一瞬でも出さないため。
  const ssoManagesGlobalRole = authConfig.value?.methods.oidc?.managesGlobalRole ?? true;
  const [searchText, setSearchText] = useState('');
  // 打つたびに問い合わせず、入力が止まってから探す。
  const { settled: settledSearchText } = useSettledValue(searchText.trim(), SEARCH_SETTLE_MS);
  if ((filter.query ?? '') !== settledSearchText)
    setFilter({ ...filter, query: settledSearchText || undefined });
  const [isCreating, setIsCreating] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(null);
  const pending =
    pendingAction && confirmation(pendingAction, pendingAction.user.id === signedInUser.id);
  return (
    <section className="admin-users">
      <SettingsPageHeader
        section="users"
        actions={
          <>
            <button className="button primary" onClick={() => setIsCreating(true)}>
              <Plus size={15} />
              {text.newLocalUser}
            </button>
            <button className="icon-button" aria-label={text.refresh} onClick={users.reload}>
              <RefreshCw size={17} />
            </button>
          </>
        }
      />
      <ListFilterBar label={text.userFilters}>
        <ListFilterSearch
          label={text.userSearch}
          placeholder={text.adminUserSearchPlaceholder}
          value={searchText}
          onChange={setSearchText}
        />
        <ListFilterSelect<NonNullable<AdminUserQuery['status']>>
          label={text.status}
          value={filter.status ?? ''}
          options={[
            { value: '', label: text.userStatusAll },
            { value: 'active', label: text.userStatusActive },
            { value: 'disabled', label: text.userStatusDisabled },
          ]}
          onChange={(status) => setFilter({ ...filter, status: status || undefined })}
        />
      </ListFilterBar>
      <Resource query={users}>
        {(items) => (
          <UsersTable
            users={items}
            currentUserId={signedInUser.id}
            lastActiveAdminId={findLastActiveGlobalAdminId(activePeople.value)}
            ssoManagesGlobalRole={ssoManagesGlobalRole}
            onAction={(user, action) => setPendingAction({ user, action })}
          />
        )}
      </Resource>
      {isCreating && (
        <LocalUserDialog onCreated={users.reload} onClose={() => setIsCreating(false)} />
      )}
      {pendingAction && pending && (
        <ConfirmDialog
          title={pending.title}
          message={pending.message}
          confirmLabel={pending.confirmLabel}
          destructive={pending.destructive}
          onConfirm={async () => {
            const result = await pending.run();
            if ('temporaryPassword' in result) setTemporaryPassword(result.temporaryPassword);
          }}
          onConfirmed={() => {
            setPendingAction(null);
            users.reload();
            activePeople.reload();
          }}
          onClose={() => setPendingAction(null)}
        />
      )}
      {temporaryPassword && (
        <Dialog title={text.userResetPasswordTitle} onClose={() => setTemporaryPassword(null)}>
          <TemporaryPasswordNotice password={temporaryPassword} />
          <footer>
            <button
              type="button"
              className="button primary"
              onClick={() => setTemporaryPassword(null)}
            >
              {text.close}
            </button>
          </footer>
        </Dialog>
      )}
    </section>
  );
}
