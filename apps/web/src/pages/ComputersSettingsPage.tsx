import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, RefreshCw } from 'lucide-react';
import type { ComputeTargetDetails, ComputeTargetOverview } from '@mmt/contracts';
import { useAuth } from '../hooks/useAuth';
import { useComputers } from '../hooks/useComputers';
import { SettingsPageHeader } from '../components/SettingsPageHeader';
import { ComputerOverviewTable } from '../components/ComputerOverviewTable';
import { ComputerDetails } from '../components/ComputerDetails';
import { ComputerDetailsHeader } from '../components/ComputerDetailsHeader';
import { ErrorNotice, Resource } from '../components/Feedback';
import { RegistryLayout } from '../components/RegistryLayout';
import { TargetDialog } from '../dialogs/TargetDialog';
import { canOpenTargetDetails } from '../lib/computeTargetOverview';
import { canAddTarget } from '../lib/permissions';
import { COMPUTER_DETAILS_PARAM } from '../layout/settingsSections';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

type TargetDialogState = { mode: 'create' } | { mode: 'edit'; target: ComputeTargetDetails };

/**
 * URLで選んだコンピュータ。選んでいなければ、ほかのレジストリの画面と同じく、開ける最初の
 * コンピュータを横に開く（URLには書かない）。
 */
function shownTargetId(targets: ComputeTargetOverview[], requestedId: string | null): string | null {
  return requestedId ?? targets.find(canOpenTargetDetails)?.id ?? null;
}

/**
 * 全体設定 → コンピュータ（/settings/computers）。誰でも開け、すべてのコンピュータを所有者、
 * 公開範囲、状態つきで並べる。誰でもここでコンピュータを足せて、足したものの所有者になる。
 * 使える・管理できるコンピュータは、選ぶと一覧の横に詳細を開く。
 */
export function ComputersSettingsPage() {
  useLocale();
  const { user } = useAuth();
  const computers = useComputers();
  const [dialog, setDialog] = useState<TargetDialogState | null>(null);
  // 開いているコンピュータはURLに持つので、ほかの画面からその詳細へリンクできる（computerDetailsPath）。
  const [params, setParams] = useSearchParams();
  const requestedTargetId = params.get(COMPUTER_DETAILS_PARAM);
  const setSelectedTargetId = (targetId: string) =>
    setParams({ [COMPUTER_DETAILS_PARAM]: targetId });
  return (
    <section className="management-page" data-testid="computers-settings">
      <SettingsPageHeader
        section="computers"
        actions={
          <>
            {canAddTarget(user) && (
              <button className="button primary" onClick={() => setDialog({ mode: 'create' })}>
                <Plus size={15} />
                {text.newTarget}
              </button>
            )}
            <button className="icon-button" aria-label={text.refresh} onClick={computers.reload}>
              <RefreshCw size={17} />
            </button>
          </>
        }
      />
      <p className="muted">{text.computersHint}</p>
      <ErrorNotice message={computers.mutation.error} />
      <Resource query={computers.overview}>
        {(targets) => {
          const list = (
            <ComputerOverviewTable
              targets={targets}
              user={user}
              selectedTargetId={shownTargetId(targets, requestedTargetId)}
              onOpen={(target) => setSelectedTargetId(target.id)}
            />
          );
          // まだ1台も無ければ、空であることと足し方だけを出す（横の詳細は空になるので出さない）。
          if (!targets.length) return list;
          const selectedTarget = computers.findDetails(shownTargetId(targets, requestedTargetId));
          return (
            <RegistryLayout selectedKey={selectedTarget?.id} list={list}>
              {selectedTarget ? (
                <>
                  <ComputerDetailsHeader
                    target={selectedTarget}
                    user={user}
                    pending={computers.mutation.pending}
                    onEdit={() => setDialog({ mode: 'edit', target: selectedTarget })}
                    onToggleEnabled={() => computers.toggleEnabled(selectedTarget)}
                  />
                  <ComputerDetails
                    key={selectedTarget.id}
                    target={selectedTarget}
                    user={user}
                    onTargetChanged={computers.reload}
                  />
                </>
              ) : (
                <p className="state-message">{text.computerSelectHint}</p>
              )}
            </RegistryLayout>
          );
        }}
      </Resource>
      {dialog && (
        <TargetDialog
          target={dialog.mode === 'edit' ? dialog.target : undefined}
          onClose={() => {
            setDialog(null);
            // コンピュータを足す1段目（と再確認）は、ダイアログが終わる前に保存する。
            computers.reload();
          }}
          onSaved={(saved) => {
            setDialog(null);
            // 保存したコンピュータは詳細を開く。siteの鍵とjob shellはそこにある。
            setSelectedTargetId(saved.id);
            computers.reload();
          }}
        />
      )}
    </section>
  );
}
