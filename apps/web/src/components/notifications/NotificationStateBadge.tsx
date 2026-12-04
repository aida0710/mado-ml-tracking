import type { NotificationChannel, NotificationRule } from '@mmt/contracts';
import {
  notificationChannelState,
  notificationRuleState,
  type NotificationChannelState,
} from '../../lib/notificationChannelReadiness';
import { useLocale } from '../../i18n/useLocale';
import { text } from '../../i18n/catalog';

// 送れない（有効なのに届かない）ものは、止めたもの（灰色）と違う注意の色にする。
const STATE_BADGE_CLASS: Record<NotificationChannelState, string> = {
  sendable: 'status-success',
  unsendable: 'status-attention',
  disabled: 'status-neutral',
};

function stateLabel(state: NotificationChannelState): string {
  if (state === 'sendable') return text.enabled;
  return state === 'unsendable' ? text.notificationStateUnsendable : text.disabled;
}

function StateBadge({ state }: { state: NotificationChannelState }) {
  useLocale();
  return <span className={`status-badge ${STATE_BADGE_CLASS[state]}`}>{stateLabel(state)}</span>;
}

/** 通知先の状態。有効でも送信設定が無ければ「送信不可」と出す。 */
export function NotificationChannelStateBadge({
  channel,
}: {
  channel: Pick<NotificationChannel, 'enabled' | 'configured'>;
}) {
  return <StateBadge state={notificationChannelState(channel)} />;
}

/** ルールの状態。通知先が無効か送れなければ「送信不可」と出し、その理由を添える。 */
export function NotificationRuleStateBadge({
  rule,
  channel,
}: {
  rule: Pick<NotificationRule, 'enabled'>;
  channel: Pick<NotificationChannel, 'enabled' | 'configured'> | undefined;
}) {
  useLocale();
  const state = notificationRuleState(rule, channel);
  if (state === 'sendable' || state === 'disabled')
    return <StateBadge state={state === 'sendable' ? 'sendable' : 'disabled'} />;
  return (
    <span className="notification-state">
      <StateBadge state="unsendable" />
      <small className="muted">
        {state === 'channelDisabled'
          ? text.notificationRuleChannelDisabled
          : text.notificationRuleChannelUnsendable}
      </small>
    </span>
  );
}
