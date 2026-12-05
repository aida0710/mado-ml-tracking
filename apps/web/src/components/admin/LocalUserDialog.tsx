import { useState } from 'react';
import type { AdminUser } from '@mmt/contracts';
import { adminUsersApi } from '../../api/adminUsers';
import { authApi } from '../../api/auth';
import { useQuery } from '../../hooks/useQuery';
import { loginMethods } from '../../lib/loginMethods';
import { useMutation } from '../../hooks/useMutation';
import { generateTemporaryPassword, isLongEnoughPassword } from '../../lib/temporaryPassword';
import { Dialog } from '../Dialog';
import { ErrorNotice } from '../Feedback';
import { RequiredMark } from '../RequiredMark';
import { TemporaryPasswordNotice } from './TemporaryPasswordNotice';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

/**
 * ローカルアカウントを作る。初回パスワードは、本人が初回ログインで変えなければならない。
 * 保存後にパスワードを一度だけ出し、管理者が本人に渡せるようにする。
 */
export function LocalUserDialog({
  onCreated,
  onClose,
}: {
  onCreated: (user: AdminUser) => void;
  onClose: () => void;
}) {
  useLocale();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState(generateTemporaryPassword);
  const [isAdmin, setIsAdmin] = useState(false);
  const [createdPassword, setCreatedPassword] = useState<string | null>(null);
  const mutation = useMutation();
  // ローカルアカウントは、サーバーがローカルログインを受け付ける間（MMT_AUTH_MODE）だけログインできる。
  const authConfig = useQuery({ key: 'auth-config', load: authApi.config });
  const isLocalLoginOff = authConfig.value !== undefined && !loginMethods(authConfig.value).local;
  if (createdPassword)
    return (
      <Dialog title={text.newLocalUser} onClose={onClose}>
        <TemporaryPasswordNotice password={createdPassword} />
        <footer>
          <button type="button" className="button primary" onClick={onClose}>
            {text.close}
          </button>
        </footer>
      </Dialog>
    );
  return (
    <Dialog title={text.newLocalUser} onClose={onClose} dismissible={!mutation.pending}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void mutation.run(async () => {
            if (!isLongEnoughPassword(password)) throw new Error(text.initialPasswordTooShort);
            const user = await adminUsersApi.create({
              username: username.trim(),
              displayName: displayName.trim(),
              ...(email.trim() ? { email: email.trim() } : {}),
              password,
              isAdmin,
            });
            setCreatedPassword(password);
            onCreated(user);
          });
        }}
      >
        {isLocalLoginOff && (
          <p className="notice warning" role="status">
            {text.localLoginDisabledNotice}
          </p>
        )}
        <fieldset disabled={mutation.pending}>
          <label className="field">
            <span>
              {text.username}
              <RequiredMark />
            </span>
            <input
              required
              autoComplete="off"
              value={username}
              placeholder={text.usernamePatternHint}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label className="field">
            <span>
              {text.displayName}
              <RequiredMark />
            </span>
            <input
              required
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </label>
          <label className="field">
            <span>{text.emailOptional}</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <div className="field">
            <label htmlFor="local-user-password">
              {text.initialPassword}
              <RequiredMark />
            </label>
            <div className="input-with-button">
              <input
                id="local-user-password"
                required
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="button"
                onClick={() => setPassword(generateTemporaryPassword())}
              >
                {text.generatePassword}
              </button>
            </div>
            <span className="muted">{text.initialPasswordHint}</span>
          </div>
          <label className="checkbox-field">
            <input
              type="checkbox"
              checked={isAdmin}
              onChange={(event) => setIsAdmin(event.target.checked)}
            />
            {text.makeGlobalAdmin}
          </label>
        </fieldset>
        <ErrorNotice message={mutation.error} />
        <footer>
          <button type="button" className="button" onClick={onClose} disabled={mutation.pending}>
            {text.cancel}
          </button>
          <button className="button primary" disabled={mutation.pending}>
            {mutation.pending ? text.loading : text.create}
          </button>
        </footer>
      </form>
    </Dialog>
  );
}
