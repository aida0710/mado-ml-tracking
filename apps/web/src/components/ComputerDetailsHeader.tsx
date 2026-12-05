import { Pencil, Power } from 'lucide-react';
import type { ComputeTargetDetails, User } from '@mmt/contracts';
import { canManageTarget } from '../lib/permissions';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * 横に開いたコンピュータの詳細の見出し。所有者と全体管理者には、編集と有効・無効の切り替えを
 * 置く。無効にするとJobを受け付けなくなるので、危険な操作の色にして編集と見分ける。
 */
export function ComputerDetailsHeader({
  target,
  user,
  pending,
  onEdit,
  onToggleEnabled,
}: {
  target: ComputeTargetDetails;
  user: Pick<User, 'id' | 'isAdmin'>;
  /** 変更を保存している途中。切り替えは保存が終わるまで待つ。 */
  pending: boolean;
  onEdit: () => void;
  onToggleEnabled: () => void;
}) {
  useLocale();
  return (
    <div className="section-heading computer-details-heading">
      <h2>{target.name}</h2>
      {canManageTarget(user, target) && (
        <div>
          <button className="button small" data-testid={`target-edit-${target.id}`} onClick={onEdit}>
            <Pencil size={14} />
            {text.editTarget}
          </button>
          <button
            className={`button small${target.enabled ? ' danger' : ''}`}
            data-testid={`target-toggle-${target.id}`}
            disabled={pending}
            onClick={onToggleEnabled}
          >
            <Power size={14} />
            {target.enabled ? text.computerDisable : text.computerEnable}
          </button>
        </div>
      )}
    </div>
  );
}
