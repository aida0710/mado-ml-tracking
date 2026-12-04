import type { PageSection, PageSectionGroup } from '../components/PageSectionNavigation';
import { text } from '../i18n/catalog';
import { datasetSharesText } from '../i18n/datasetShares';
import { pluginsText } from '../i18n/plugins';
import { projectsText } from '../i18n/projects';

/** Projectの設定ページの各部分の要素id。ページとその目次の両方が読む。 */
export const PROJECT_SETTINGS_SECTION_IDS = {
  project: 'settings-project',
  usage: 'settings-usage',
  members: 'settings-members',
  groups: 'settings-groups',
  serviceAccounts: 'settings-service-accounts',
  tokens: 'settings-tokens',
  connection: 'settings-connection',
  storageConnections: 'settings-storage-connections',
  datasetShares: 'settings-dataset-shares',
  notifications: 'settings-notifications',
  audit: 'settings-audit',
  archive: 'settings-archive',
} as const;

type ProjectSettingsSection = PageSection & { isAdminOnly: boolean };

const ids = PROJECT_SETTINGS_SECTION_IDS;
// ページの部分を組ごとに表示順に並べる。組はページで隣り合う部分のまとまりで、目次の見出しになる:
// Projectそのもの（説明・公開範囲・保存先と容量）、だれが使えるか（メンバー・group・Service
// Account・token）、外からの接続（SDK・mado S3 Data Catalogのストレージ接続・ほかのProjectへの
// データセットの共有）、運用（通知・監査ログ・アーカイブ）。「自分のAPI token」は、そのtokenを使う
// 「SDKから接続」のすぐ前に置く。admin専用の部分は、各部分が自分で判断してProject adminにだけ出す
// （Service Account、通知、監査ログ、アーカイブ）。ラベルが表示言語に従うよう、呼ぶたびに作る。
const getSectionGroups = (): { label: string; sections: ProjectSettingsSection[] }[] => [
  {
    label: projectsText.projectSettingsGroupGeneral,
    sections: [
      { id: ids.project, label: text.project, isAdminOnly: false },
      { id: ids.usage, label: text.artifactUsage, isAdminOnly: false },
    ],
  },
  {
    label: projectsText.projectSettingsGroupAccess,
    sections: [
      { id: ids.members, label: text.members, isAdminOnly: false },
      { id: ids.groups, label: text.groupBindings, isAdminOnly: false },
      { id: ids.serviceAccounts, label: text.serviceAccounts, isAdminOnly: true },
      { id: ids.tokens, label: text.personalTokens, isAdminOnly: false },
    ],
  },
  {
    label: projectsText.projectSettingsGroupConnections,
    sections: [
      { id: ids.connection, label: text.recordingConnection, isAdminOnly: false },
      {
        id: ids.storageConnections,
        label: pluginsText.projectStorageConnections,
        isAdminOnly: false,
      },
      { id: ids.datasetShares, label: datasetSharesText.datasetShares, isAdminOnly: false },
    ],
  },
  {
    label: projectsText.projectSettingsGroupOperations,
    sections: [
      { id: ids.notifications, label: text.notifications, isAdminOnly: true },
      { id: ids.audit, label: text.auditEvents, isAdminOnly: true },
      { id: ids.archive, label: text.projectArchiveTitle, isAdminOnly: true },
    ],
  },
];

/**
 * この利用者に見える、Projectの設定ページの部分を組ごとに。目次に使う。見える部分が1つも無い組
 * （Project admin以外の運用）は、見出しごと出さない。
 */
export function projectSettingsSectionGroups(isProjectAdmin: boolean): PageSectionGroup[] {
  return getSectionGroups()
    .map((group) => ({
      label: group.label,
      sections: group.sections
        .filter((section) => isProjectAdmin || !section.isAdminOnly)
        .map(({ id, label }) => ({ id, label })),
    }))
    .filter((group) => group.sections.length > 0);
}
