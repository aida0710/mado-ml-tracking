import { useState } from 'react';
import type { NotificationChannel, NotificationChannelKind, NotificationTestResult } from '@mmt/contracts';
import { notificationsApi } from '../../api/notifications';
import { useAuth } from '../../hooks/useAuth';
import { useMutation } from '../../hooks/useMutation';
import { useQuery } from '../../hooks/useQuery';
import type { NotificationSettingsState } from '../../hooks/useNotificationSettings';
import { isGlobalAdmin } from '../../lib/permissions';
import { describeNotificationError } from '../../lib/notificationErrorText';
import { buildChannelCreate, buildChannelPatch } from '../../lib/notificationInput';
import {
  missingEnvironmentNames,
  referencedEnvironmentNames,
} from '../../lib/notificationChannelReadiness';
import { getFieldValue } from '../../lib/formValues';
import type { FieldSuggestions, FormField, FormValues } from '../../types/form';
import { ResponsiveTable } from '../ResponsiveTable';
import { ErrorNotice, Resource } from '../Feedback';
import { FormDialog } from '../FormDialog';
import { NotificationChannelStateBadge } from './NotificationStateBadge';
import { useLocale } from '../../i18n/useLocale';
import { text, textTemplates } from '../../i18n/catalog';
import { notificationChannelKindLabels, notificationsTextTemplates } from '../../i18n/notifications';
import { formatList, joinSentences } from '../../i18n/textJoining';

/**
 * Projectのルールが使える通知先。追加・変更できるのは全体管理者だけ（APIと同じ）。Project admin
 * には、空の一覧を見せる代わりに誰に頼めばよいかを伝える。
 */
export function NotificationChannelSection({
  settings,
  projectId,
}: {
  settings: NotificationSettingsState;
  projectId: string;
}) {
  useLocale();
  const { user } = useAuth();
  const canEditChannels = isGlobalAdmin(user);
  // APIはほかの人には名前の一覧を返さないので、管理者だけが取りに行く。
  const environmentNames = useQuery({
    key: canEditChannels ? 'notification-environment-names' : null,
    load: notificationsApi.environmentNames,
  });
  const [editing, setEditing] = useState<NotificationChannel | 'new' | null>(null);
  const [savedUnconfigured, setSavedUnconfigured] = useState<string | null>(null);
  const test = useMutation();
  const [testResult, setTestResult] = useState<NotificationTestResult | null>(null);
  const runTest = (channel: NotificationChannel) =>
    void test
      .run(() => settings.testChannel(channel.id))
      .then((result) => {
        if (!result) return;
        setTestResult(result);
      });
  return (
    <>
      <div className="section-heading">
        <h3>{text.notificationChannels}</h3>
        {canEditChannels && (
          <button className="button small" onClick={() => setEditing('new')}>
            {text.newNotificationChannel}
          </button>
        )}
      </div>
      <p className="muted">
        {canEditChannels
          ? joinSentences([text.notificationChannelHint, text.notificationEmailHint])
          : text.notificationChannelsAdminOnly}
      </p>
      {savedUnconfigured && (
        <div className="notice warning" role="status">
          {textTemplates.notificationChannelSavedUnconfigured(savedUnconfigured)}
        </div>
      )}
      {testResult && (
        <div className="notice" role="status">
          {testResult.delivered
            ? text.notificationTestDelivered
            : `${textTemplates.notificationTestError(
                describeNotificationError(testResult.error ?? ''),
              )} ${text.notificationTestNotInHistory}`}
        </div>
      )}
      <ErrorNotice message={test.error} />
      <Resource query={settings.channels}>
        {(channels) => (
          <ResponsiveTable
            rows={channels}
            rowKey={(channel) => channel.id}
            empty={text.notificationChannelsEmpty}
            columns={[
              {
                key: 'name',
                priority: 'primary',
                header: text.name,
                render: (channel) => channel.name,
              },
              {
                key: 'kind',
                priority: 'secondary',
                header: text.notificationChannelKind,
                render: (channel) => notificationChannelKindLabels[channel.kind],
              },
              {
                key: 'scope',
                priority: 'secondary',
                header: text.notificationChannelScope,
                render: (channel) =>
                  channel.projectId ? text.notificationScopeProject : text.notificationScopeGlobal,
              },
              {
                key: 'destination',
                priority: 'secondary',
                header: text.notificationDestination,
                className: 'mono',
                render: (channel) =>
                  channel.kind === 'email' ? channel.recipients.join(', ') : channel.urlEnv,
              },
              {
                key: 'configured',
                priority: 'secondary',
                header: text.notificationConfigured,
                render: (channel) => configuredLabel(channel),
              },
              {
                key: 'enabled',
                priority: 'primary',
                header: text.status,
                render: (channel) => <NotificationChannelStateBadge channel={channel} />,
              },
              ...(canEditChannels
                ? [
                    {
                      key: 'actions',
                      priority: 'secondary' as const,
                      header: text.actions,
                      render: (channel: NotificationChannel) => (
                        <div className="access-actions">
                          <button
                            className="button small"
                            aria-label={notificationsTextTemplates.editNotificationChannelFor(channel.name)}
                            onClick={() => setEditing(channel)}
                          >
                            {text.edit}
                          </button>
                          <button
                            className="button small"
                            disabled={test.pending}
                            aria-label={notificationsTextTemplates.testNotificationChannelFor(channel.name)}
                            onClick={() => runTest(channel)}
                          >
                            {text.notificationTest}
                          </button>
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Resource>
      {editing && (
        <FormDialog
          title={editing === 'new' ? text.newNotificationChannel : text.editNotificationChannel}
          submitLabel={editing === 'new' ? text.add : text.save}
          fields={channelFields({
            channel: editing === 'new' ? undefined : editing,
            environmentNames: environmentNames.value,
          })}
          notice={(values) => (
            <MissingEnvironmentNotice
              names={missingEnvironmentNames(
                referencedEnvironmentNames(channelKind(values, editing), values),
                environmentNames.value,
              )}
            />
          )}
          onSubmit={(values) =>
            editing === 'new'
              ? settings.createChannel(buildChannelCreate(values, projectId))
              : settings.updateChannel(editing.id, buildChannelPatch(values, editing))
          }
          onSaved={(saved) => {
            setEditing(null);
            setSavedUnconfigured(saved.configured ? null : saved.name);
            settings.channels.reload();
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function MissingEnvironmentNotice({ names }: { names: string[] }) {
  useLocale();
  if (!names.length) return null;
  return (
    <p className="notice warning" role="status">
      {textTemplates.notificationEnvironmentMissing(formatList(names))}
    </p>
  );
}

// メールの通知先には自分の変数が無い。サーバーにSMTPの設定が無ければ未設定になる。
function configuredLabel(channel: NotificationChannel): string {
  if (channel.configured) return text.notificationConfiguredYes;
  return channel.kind === 'email'
    ? text.notificationSmtpUnconfigured
    : text.notificationConfiguredNo;
}

// 保存した通知先は種類を変えない。新しい通知先はフォームで選んだ種類になる。
function channelKind(
  values: FormValues,
  editing: NotificationChannel | 'new',
): NotificationChannelKind {
  return editing === 'new'
    ? (getFieldValue(values, 'kind') as NotificationChannelKind)
    : editing.kind;
}

/** サーバーの変数名のうち、入力した文字で始まるもの。サーバーに変数が無ければその旨の注記。 */
function suggestEnvironmentNames(available: string[] | undefined) {
  return async (typed: string): Promise<FieldSuggestions> => {
    if (!available) return { items: [] };
    if (!available.length) return { items: [], note: text.notificationEnvNameNoCandidates };
    const prefix = typed.trim().toUpperCase();
    return { items: available.filter((name) => name.startsWith(prefix)) };
  };
}

function channelFields({
  channel,
  environmentNames,
}: {
  channel?: NotificationChannel;
  environmentNames: string[] | undefined;
}): FormField[] {
  const kindOf = (values: FormValues) => channel?.kind ?? (values.kind as string);
  const suggest = suggestEnvironmentNames(environmentNames);
  return [
    ...(channel
      ? []
      : [
          {
            name: 'kind',
            label: text.notificationChannelKind,
            type: 'select' as const,
            defaultValue: 'slack_webhook',
            options: Object.entries(notificationChannelKindLabels).map(([value, label]) => ({
              value,
              label,
            })),
          },
          {
            name: 'scope',
            label: text.notificationChannelScope,
            type: 'select' as const,
            defaultValue: 'project',
            options: [
              { value: 'project', label: text.notificationScopeProject },
              { value: 'global', label: text.notificationScopeGlobal },
            ],
          },
        ]),
    { name: 'name', label: text.name, required: true, maxLength: 100, defaultValue: channel?.name },
    {
      name: 'urlEnv',
      label: text.notificationUrlEnv,
      required: true,
      placeholder: 'MMT_NOTIFICATION_ALERTS_URL',
      defaultValue: channel?.urlEnv ?? '',
      visible: (values) => kindOf(values) !== 'email',
      suggest,
      offerSuggestionsWhenEmpty: true,
      suggestionsRefreshKey: environmentNames?.length,
      hint: text.notificationEnvNameHint,
    },
    {
      name: 'secretEnv',
      label: text.notificationSecretEnv,
      required: true,
      placeholder: 'MMT_NOTIFICATION_WEBHOOK_SECRET',
      defaultValue: channel?.secretEnv ?? '',
      visible: (values) => kindOf(values) === 'webhook',
      suggest,
      offerSuggestionsWhenEmpty: true,
      suggestionsRefreshKey: environmentNames?.length,
    },
    {
      name: 'recipients',
      label: text.notificationRecipients,
      type: 'textarea',
      required: true,
      placeholder: 'ml-team@example.com',
      defaultValue: channel?.recipients.join('\n') ?? '',
      visible: (values) => kindOf(values) === 'email',
    },
    {
      name: 'enabled',
      label: text.enabled,
      type: 'checkbox',
      defaultValue: String(channel?.enabled ?? true),
    },
  ];
}
