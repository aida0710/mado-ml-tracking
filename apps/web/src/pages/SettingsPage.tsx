import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useProject } from '../hooks/useProject';
import { useAuditEvents } from '../hooks/useAuditEvents';
import { useProjectMembers } from '../hooks/useProjectMembers';
import { useServiceAccounts } from '../hooks/useServiceAccounts';
import { useShowsExecutionScreens } from '../hooks/useShowsExecutionScreens';
import { PageHeader } from '../components/PageHeader';
import { ProjectSettings } from '../components/ProjectSettings';
import { ArtifactUsageSummary } from '../components/ArtifactUsageSummary';
import { ProjectStorageConnections } from '../components/ProjectStorageConnections';
import { RecordingConnectionGuide } from '../components/RecordingConnectionGuide';
import { ProjectMembers } from '../components/ProjectMembers';
import { ProjectGroupBindings } from '../components/ProjectGroupBindings';
import { ProjectDatasetShares } from '../components/ProjectDatasetShares';
import { ProjectTokens } from '../components/ProjectTokens';
import { ProjectServiceAccounts } from '../components/ProjectServiceAccounts';
import { NotificationSettings } from '../components/NotificationSettings';
import { ProjectArchiveSection } from '../components/ProjectArchiveSection';
import { AuditEventLog } from '../components/AuditEventLog';
import { ProjectSettingsContents } from '../components/ProjectSettingsContents';
import { projectAdminNames } from '../lib/projectAdminGrants';
import { settingsSectionPath } from '../layout/settingsSections';
import {
  PROJECT_SETTINGS_SECTION_IDS as sectionIds,
  projectSettingsSections,
} from '../lib/projectSettingsSections';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';

/**
 * 開いているProject自身の設定。Projectの作成と一覧は、Projectの切り替えと全体管理が受け持つ。
 */
export function SettingsPage() {
  useLocale();
  const { project, isProjectAdmin, canEdit } = useProject();
  const showsExecutionScreens = useShowsExecutionScreens(project.id);
  // APIはProject adminでない人を拒むので、その人は監査ログを要求しない。
  const audit = useAuditEvents(isProjectAdmin ? { projectId: project.id } : null);
  // groupへの付与を変えたときにメンバー一覧の実効Roleも更新されるよう、共有する。
  const projectMembers = useProjectMembers(project.id);
  // Service Accountに発行したtokenがProjectのtokenの一覧に出るよう、共有する。
  const serviceAccounts = useServiceAccounts(project.id, isProjectAdmin);
  // ProjectTokensは個人のtokenを自分で読むので、マウントし直して、SDKとMLflowのガイドから
  // 発行したtokenを出す。
  const [tokenListRevision, setTokenListRevision] = useState(0);
  const reloadTokenLists = () => {
    setTokenListRevision((revision) => revision + 1);
    if (isProjectAdmin) serviceAccounts.projectTokens.reload();
  };
  return (
    <section className="page management-page">
      <PageHeader title={text.settings} eyebrow={project.name} />
      {!showsExecutionScreens && (
        <p className="muted">
          {text.executionScreensHiddenHint}{' '}
          <Link to={settingsSectionPath('computers')}>{text.openComputerSettings}</Link>
        </p>
      )}
      <ProjectSettingsContents sections={projectSettingsSections(isProjectAdmin)} />
      {/* 各部分をそれぞれのアンカーで包むので、各部分は目次を知らなくてよい。 */}
      <div className="settings-grid">
        <div id={sectionIds.project} className="settings-anchor">
          <ProjectSettings
            adminNames={
              projectMembers.members.value && projectAdminNames(projectMembers.members.value)
            }
          />
        </div>
        <div id={sectionIds.usage} className="settings-anchor">
          <ArtifactUsageSummary projectId={project.id} />
        </div>
      </div>
      <div className="settings-stack">
        <div id={sectionIds.storageConnections} className="settings-anchor">
          <ProjectStorageConnections projectId={project.id} canEdit={canEdit} />
        </div>
        <div id={sectionIds.connection} className="settings-anchor">
          <RecordingConnectionGuide onTokenCreated={reloadTokenLists} />
        </div>
        <div id={sectionIds.members} className="settings-anchor">
          <ProjectMembers projectMembers={projectMembers} />
        </div>
        <div id={sectionIds.groups} className="settings-anchor">
          <ProjectGroupBindings projectMembers={projectMembers} />
        </div>
        <div id={sectionIds.datasetShares} className="settings-anchor">
          <ProjectDatasetShares />
        </div>
        {isProjectAdmin && (
          <div id={sectionIds.serviceAccounts} className="settings-anchor">
            <ProjectServiceAccounts access={serviceAccounts} />
          </div>
        )}
        <div id={sectionIds.tokens} className="settings-anchor">
          <ProjectTokens key={tokenListRevision} projectTokens={serviceAccounts.projectTokens} />
        </div>
        {isProjectAdmin && (
          <div id={sectionIds.notifications} className="settings-anchor">
            <NotificationSettings />
          </div>
        )}
        {isProjectAdmin && (
          <section id={sectionIds.audit} className="settings-section settings-anchor">
            <div className="section-heading">
              <h2>{text.auditEvents}</h2>
            </div>
            <AuditEventLog audit={audit} />
          </section>
        )}
        {isProjectAdmin && (
          <div id={sectionIds.archive} className="settings-anchor">
            <ProjectArchiveSection />
          </div>
        )}
      </div>
    </section>
  );
}
