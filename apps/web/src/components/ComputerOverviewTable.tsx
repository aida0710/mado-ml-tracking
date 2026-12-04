import type { ComputeTargetOverview, User } from '@mmt/contracts';
import { ResponsiveTable } from './ResponsiveTable';
import { ComputeTargetKind } from './ComputeTargetKind';
import { ComputeTargetState } from './ComputeTargetState';
import { VisibilityLabel } from './VisibilityLabel';
import { canOpenTargetDetails, launcherStatusLabel } from '../lib/computeTargetOverview';
import { targetOwnerLabel } from '../lib/siteComputerDisplay';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { joinSentences } from '../i18n/textJoining';

/**
 * 全体設定 → コンピュータに並ぶすべてのコンピュータ。使えるか管理できる行は、選ぶと横に詳細を
 * 開く（編集と有効・無効の切り替えも詳細に置く）。種類・所有者・公開範囲は名前の下に添え、
 * スマートフォンでも行のまま見えるようにする。ほかの人の非公開のコンピュータは、名前、種類、
 * 所有者、公開範囲、状態だけを表示する。
 */
export function ComputerOverviewTable({
  targets,
  user,
  selectedTargetId,
  onOpen,
}: {
  targets: ComputeTargetOverview[];
  user: Pick<User, 'id'>;
  selectedTargetId: string | null;
  /** 一覧の横に詳細を開く。siteなら詳細、sshかlocalなら概要と確認。 */
  onOpen: (target: ComputeTargetOverview) => void;
}) {
  useLocale();
  return (
    <ResponsiveTable
      rows={targets}
      rowKey={(target) => target.id}
      selectedKey={selectedTargetId ?? undefined}
      onRowClick={(target) => {
        if (canOpenTargetDetails(target)) onOpen(target);
      }}
      empty={joinSentences([text.noComputers, text.noComputersNextStep])}
      columns={[
        {
          key: 'name',
          priority: 'primary',
          header: text.name,
          render: (target) => (
            <div className="computer-row-name">
              {canOpenTargetDetails(target) ? (
                <button
                  className="link-button"
                  data-testid={`target-details-${target.id}`}
                  onClick={() => onOpen(target)}
                >
                  {target.name}
                </button>
              ) : (
                <span>{target.name}</span>
              )}
              <span className="computer-row-meta">
                <ComputeTargetKind target={target} />
                <span>{targetOwnerLabel(target, user.id)}</span>
                <VisibilityLabel visibility={target.visibility} />
              </span>
            </div>
          ),
        },
        {
          key: 'state',
          priority: 'secondary',
          header: text.status,
          render: (target) => (
            <ComputeTargetState
              enabled={target.enabled}
              launcherStatus={launcherStatusLabel(target)}
            />
          ),
        },
        {
          key: 'usable',
          priority: 'primary',
          header: text.computerUsable,
          className: 'computer-row-usable',
          render: (target) => (target.usable ? text.computerUsableYes : text.computerUsableNo),
        },
      ]}
    />
  );
}
