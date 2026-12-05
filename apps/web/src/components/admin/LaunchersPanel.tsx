import { useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import type { Launcher, LauncherCreated } from '@mmt/contracts';
import { launchersApi } from '../../api/launchers';
import { useQuery } from '../../hooks/useQuery';
import { documentationUrl, LAUNCHER_SETUP_DOCUMENT } from '../../lib/documentationLinks';
import { getFieldValue } from '../../lib/formValues';
import { ConfirmDialog } from '../ConfirmDialog';
import { FormDialog } from '../FormDialog';
import { Resource } from '../Feedback';
import { SettingsPageHeader } from '../SettingsPageHeader';
import { LaunchersTable } from './LaunchersTable';
import { LauncherTokenDialog } from '../../dialogs/LauncherTokenDialog';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';
import { launchersTextTemplates } from '../../i18n/launchers';

// APIのランチャー名の長さの上限に合わせる。
const MAX_LAUNCHER_NAME_LENGTH = 200;

type LauncherAction = { kind: 'rotate' | 'revoke'; launcher: Launcher };

/**
 * 全体管理の「ランチャー」。ランチャーの登録、tokenの作り直し、失効を行う。新しいtokenは
 * 一度だけ、launcher.tomlの例とともに出す。
 */
export function LaunchersPanel() {
  useLocale();
  const launchers = useQuery({ key: 'launchers', load: launchersApi.list });
  const [isCreating, setCreating] = useState(false);
  const [action, setAction] = useState<LauncherAction | null>(null);
  const [issued, setIssued] = useState<LauncherCreated | null>(null);
  const showIssued = (created: LauncherCreated) => {
    setIssued(created);
    launchers.reload();
  };
  return (
    <section className="admin-launchers">
      <SettingsPageHeader
        section="launchers"
        actions={
          <>
            <button className="button primary" onClick={() => setCreating(true)}>
              <Plus size={15} />
              {text.newLauncher}
            </button>
            <button className="icon-button" aria-label={text.refresh} onClick={launchers.reload}>
              <RefreshCw size={17} />
            </button>
          </>
        }
      />
      <p className="muted">
        {text.launchersDescription}{' '}
        <a href={documentationUrl(LAUNCHER_SETUP_DOCUMENT)} target="_blank" rel="noreferrer">
          {text.launcherSetupGuide}
        </a>
      </p>
      <Resource query={launchers}>
        {(items) => (
          <LaunchersTable
            launchers={items}
            onRotateToken={(launcher) => setAction({ kind: 'rotate', launcher })}
            onRevoke={(launcher) => setAction({ kind: 'revoke', launcher })}
          />
        )}
      </Resource>
      {isCreating && (
        <FormDialog
          title={text.newLauncher}
          submitLabel={text.register}
          fields={[
            { name: 'name', label: text.name, required: true, maxLength: MAX_LAUNCHER_NAME_LENGTH },
          ]}
          onSubmit={(values) => launchersApi.create({ name: getFieldValue(values, 'name').trim() })}
          onSaved={(created) => {
            setCreating(false);
            showIssued(created);
          }}
          onClose={() => setCreating(false)}
        />
      )}
      {action?.kind === 'rotate' && (
        <ConfirmDialog
          title={text.launcherRotateTitle}
          message={launchersTextTemplates.launcherRotateConfirm(action.launcher.name)}
          confirmLabel={text.launcherRotateToken}
          destructive
          onConfirm={async () => showIssued(await launchersApi.rotateToken(action.launcher.id))}
          onConfirmed={() => setAction(null)}
          onClose={() => setAction(null)}
        />
      )}
      {action?.kind === 'revoke' && (
        <ConfirmDialog
          title={text.launcherRevokeTitle}
          message={launchersTextTemplates.launcherRevokeConfirm(action.launcher.name)}
          confirmLabel={text.launcherRevoke}
          destructive
          onConfirm={() => launchersApi.revoke(action.launcher.id)}
          onConfirmed={() => {
            setAction(null);
            launchers.reload();
          }}
          onClose={() => setAction(null)}
        />
      )}
      {issued && <LauncherTokenDialog issued={issued} onClose={() => setIssued(null)} />}
    </section>
  );
}
