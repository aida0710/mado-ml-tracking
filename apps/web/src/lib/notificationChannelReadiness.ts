import type {
  NotificationChannel,
  NotificationChannelKind,
  NotificationRule,
} from '@mmt/contracts';
import { getFieldValue, type FormValues } from './formValues';

/**
 * 通知先のフォームが種類ごとに参照する変数名。SlackはそのURL、webhookはURLと署名の鍵、メールは
 * 無し（サーバーのSMTPの設定で送る）。
 */
export function referencedEnvironmentNames(
  kind: NotificationChannelKind,
  values: FormValues,
): string[] {
  if (kind === 'email') return [];
  const names = [getFieldValue(values, 'urlEnv')];
  if (kind === 'webhook') names.push(getFieldValue(values, 'secretEnv'));
  return names.map((name) => name.trim()).filter(Boolean);
}

/**
 * 参照している名前のうち、APIサーバーに値が無いもの。サーバーの一覧を読み込んでいる間
 * （`available`がundefined）は何も挙げず、分かる前にフォームが警告しないようにする。
 */
export function missingEnvironmentNames(
  referenced: string[],
  available: string[] | undefined,
): string[] {
  if (!available) return [];
  return referenced.filter((name) => !available.includes(name));
}

/** 新しいルールで最初に選ぶ通知先。送れる最初のもの、無ければ一覧の最初のもの。 */
export function defaultRuleChannelId(channels: NotificationChannel[]): string {
  return (channels.find((channel) => channel.configured) ?? channels[0])?.id ?? '';
}

/**
 * 通知先が今送れるか。有効でも、API serverに送信設定（環境変数・SMTP）が無ければ送れない。
 * 「有効」とだけ出すと、届かない通知先が届くように見えるので分ける。
 */
export type NotificationChannelState = 'sendable' | 'unsendable' | 'disabled';

export function notificationChannelState(
  channel: Pick<NotificationChannel, 'enabled' | 'configured'>,
): NotificationChannelState {
  if (!channel.enabled) return 'disabled';
  return channel.configured ? 'sendable' : 'unsendable';
}

/**
 * ルールが今送れるか。ルールが有効でも、通知先が無効か送れなければ届かない。通知先を読み込む
 * 前（`channel`がundefined）はルールだけで決める。
 */
export type NotificationRuleState =
  | 'sendable'
  | 'disabled'
  | 'channelDisabled'
  | 'channelUnsendable';

export function notificationRuleState(
  rule: Pick<NotificationRule, 'enabled'>,
  channel: Pick<NotificationChannel, 'enabled' | 'configured'> | undefined,
): NotificationRuleState {
  if (!rule.enabled) return 'disabled';
  if (!channel) return 'sendable';
  const channelState = notificationChannelState(channel);
  if (channelState === 'disabled') return 'channelDisabled';
  return channelState === 'unsendable' ? 'channelUnsendable' : 'sendable';
}
