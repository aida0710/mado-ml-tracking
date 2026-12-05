import { useState } from 'react';
import type { NotificationChannel, NotificationRule, RunKind } from '@mmt/contracts';
import { NOTIFICATION_EVENT_TYPES } from '@mmt/contracts';
import { useAuth } from '../../hooks/useAuth';
import { useMutation } from '../../hooks/useMutation';
import type { NotificationSettingsState } from '../../hooks/useNotificationSettings';
import { isGlobalAdmin } from '../../lib/permissions';
import { buildRuleSettings, describeRuleFilter } from '../../lib/notificationInput';
import { defaultRuleChannelId } from '../../lib/notificationChannelReadiness';
import { getFieldValue } from '../../lib/formValues';
import type { FormField } from '../../types/form';
import { ResponsiveTable } from '../ResponsiveTable';
import { ErrorNotice, Resource } from '../Feedback';
import { FormDialog } from '../FormDialog';
import { NotificationRuleStateBadge } from './NotificationStateBadge';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';
import {
  notificationChannelKindLabels,
  notificationEventTypeLabels,
  notificationsTextTemplates,
} from '../../i18n/notifications';
import { formatList } from '../../i18n/textJoining';

const RUN_KINDS: RunKind[] = ['training', 'finetuning', 'inference', 'evaluation', 'processing'];
const runKindLabel = (kind: RunKind) => text[kind];

/**
 * Projectの通知ルール。ルールには通知先が要り、通知先を追加できるのは全体管理者だけなので、
 * 通知先が無いときはボタンを無効のままにし、誰に頼めばよいかを伝える。作ったルールは同じ
 * フォームで変えられる。
 */
export function NotificationRuleSection({ settings }: { settings: NotificationSettingsState }) {
  useLocale();
  const { user } = useAuth();
  const [editing, setEditing] = useState<NotificationRule | 'new' | null>(null);
  const toggle = useMutation();
  const channels = settings.channels.value;
  const hasNoChannel = channels !== undefined && channels.length === 0;
  const channelName = (channelId: string) =>
    channels?.find((channel) => channel.id === channelId)?.name ?? channelId;
  const setEnabled = (rule: NotificationRule) =>
    void toggle
      .run(() => settings.updateRule(rule.id, { enabled: !rule.enabled }))
      .then((updated) => updated && settings.rules.reload());
  return (
    <>
      <div className="section-heading">
        <h3>{text.notificationRules}</h3>
        <button
          className="button small"
          disabled={channels === undefined || hasNoChannel}
          onClick={() => setEditing('new')}
        >
          {text.newNotificationRule}
        </button>
      </div>
      {hasNoChannel && (
        <p className="notice">
          {isGlobalAdmin(user)
            ? text.notificationRuleNeedsChannelAdmin
            : text.notificationRuleNeedsChannel}
        </p>
      )}
      <ErrorNotice message={toggle.error} />
      <Resource query={settings.rules}>
        {(rules) => (
          <ResponsiveTable
            rows={rules}
            rowKey={(rule) => rule.id}
            empty={text.notificationRulesEmpty}
            columns={[
              {
                key: 'channel',
                priority: 'primary',
                header: text.notificationRuleChannel,
                render: (rule) => channelName(rule.channelId),
              },
              {
                key: 'events',
                priority: 'secondary',
                header: text.notificationRuleEvents,
                render: (rule) =>
                  formatList(rule.eventTypes.map((type) => notificationEventTypeLabels[type])),
              },
              {
                key: 'filter',
                priority: 'secondary',
                header: text.notificationRuleFilter,
                render: (rule) => describeRuleFilter(rule.filter, runKindLabel),
              },
              {
                key: 'enabled',
                priority: 'primary',
                header: text.status,
                render: (rule) => (
                  <NotificationRuleStateBadge
                    rule={rule}
                    channel={channels?.find((channel) => channel.id === rule.channelId)}
                  />
                ),
              },
              {
                key: 'actions',
                priority: 'secondary',
                header: text.actions,
                render: (rule) => (
                  <div className="access-actions">
                    <button
                      className="button small"
                      aria-label={notificationsTextTemplates.editNotificationRuleFor(
                        channelName(rule.channelId),
                      )}
                      disabled={channels === undefined}
                      onClick={() => setEditing(rule)}
                    >
                      {text.edit}
                    </button>
                    <button
                      className="button small"
                      aria-label={notificationsTextTemplates.toggleNotificationRuleFor(
                        channelName(rule.channelId),
                        rule.enabled ? text.notificationDisable : text.notificationEnable,
                      )}
                      disabled={toggle.pending}
                      onClick={() => setEnabled(rule)}
                    >
                      {rule.enabled ? text.notificationDisable : text.notificationEnable}
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Resource>
      {editing && channels && (
        <FormDialog
          title={editing === 'new' ? text.newNotificationRule : text.editNotificationRule}
          fields={ruleFields({
            settings,
            channels,
            rule: editing === 'new' ? undefined : editing,
          })}
          notice={(values) =>
            channels.find((channel) => channel.id === getFieldValue(values, 'channelId'))
              ?.configured === false && (
              <p className="notice warning" role="status">
                {text.notificationRuleChannelUnconfigured}
              </p>
            )
          }
          onSubmit={(values) =>
            editing === 'new'
              ? settings.createRule(buildRuleSettings(values))
              : settings.updateRule(editing.id, buildRuleSettings(values))
          }
          onSaved={() => {
            setEditing(null);
            settings.rules.reload();
          }}
          onClose={() => setEditing(null)}
          submitLabel={editing === 'new' ? text.create : text.save}
        />
      )}
    </>
  );
}

// サーバーの設定が無い通知先も選べるまま残す（後で設定されることがある）が、その旨を出す。
function channelChoiceLabel(channel: NotificationChannel): string {
  const kind = notificationChannelKindLabels[channel.kind];
  return channel.configured
    ? textTemplates.notificationChannelChoice(channel.name, kind)
    : textTemplates.notificationChannelChoiceUnconfigured(channel.name, kind);
}

/** ルールのフォームの欄。`rule`を渡すと、その設定を初期値にする（変更のとき）。 */
function ruleFields({
  settings,
  channels,
  rule,
}: {
  settings: NotificationSettingsState;
  channels: NotificationChannel[];
  rule?: NotificationRule;
}): FormField[] {
  return [
    {
      name: 'channelId',
      label: text.notificationRuleChannel,
      type: 'select',
      required: true,
      defaultValue: rule?.channelId ?? defaultRuleChannelId(channels),
      options: channels.map((channel) => ({
        value: channel.id,
        label: channelChoiceLabel(channel),
      })),
    },
    {
      name: 'eventTypes',
      label: text.notificationRuleEvents,
      type: 'checkboxes',
      required: true,
      defaultValue: rule?.eventTypes ?? ['run.failed'],
      options: NOTIFICATION_EVENT_TYPES.map((type) => ({
        value: type,
        label: notificationEventTypeLabels[type],
      })),
    },
    {
      name: 'runKinds',
      label: text.notificationRuleRunKinds,
      type: 'checkboxes',
      defaultValue: rule?.filter.runKinds ?? [],
      options: RUN_KINDS.map((kind) => ({ value: kind, label: runKindLabel(kind) })),
    },
    {
      name: 'experimentIds',
      label: text.notificationRuleExperiments,
      type: 'checkboxes',
      defaultValue: rule?.filter.experimentIds ?? [],
      options: (settings.experiments.value ?? []).map((experiment) => ({
        value: experiment.id,
        label: experiment.name,
      })),
    },
    {
      name: 'automationOnly',
      label: text.notificationRuleAutomationOnly,
      type: 'checkbox',
      defaultValue: String(rule?.filter.automationOnly ?? false),
    },
  ];
}
