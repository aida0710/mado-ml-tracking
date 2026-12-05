import { Link } from "react-router-dom";
import { useProject } from "../hooks/useProject";
import { useProjectMembers } from "../hooks/useProjectMembers";
import { useServiceAccounts } from "../hooks/useServiceAccounts";
import { useShowsExecutionScreens } from "../hooks/useShowsExecutionScreens";
import { PageHeader } from "../components/PageHeader";
import { ProjectSettings } from "../components/ProjectSettings";
import { ArtifactUsageSummary } from "../components/ArtifactUsageSummary";
import { ProjectStorageConnections } from "../components/ProjectStorageConnections";
import { RecordingConnectionGuide } from "../components/RecordingConnectionGuide";
import { ProjectMembers } from "../components/ProjectMembers";
import { ProjectGroupBindings } from "../components/ProjectGroupBindings";
import { ProjectDatasetShares } from "../components/ProjectDatasetShares";
import { ProjectTokens } from "../components/ProjectTokens";
import { ProjectServiceAccounts } from "../components/ProjectServiceAccounts";
import { NotificationSettings } from "../components/NotificationSettings";
import { ProjectArchiveSection } from "../components/ProjectArchiveSection";
import { ProjectAuditSection } from "../components/ProjectAuditSection";
import { PageWithSections } from "../components/PageSectionNavigation";
import { projectAdminNames } from "../lib/projectAdminGrants";
import { settingsSectionPath } from "../layout/settingsSections";
import {
  PROJECT_SETTINGS_SECTION_IDS as sectionIds,
  projectSettingsSectionGroups,
} from "../lib/projectSettingsSections";
import { useLocale } from "../i18n/useLocale";
import { text } from "../i18n/catalog";

/**
 * 開いているProject自身の設定。Projectの作成と一覧は、Projectの切り替えと全体管理が受け持つ。
 */
export function SettingsPage() {
  useLocale();
  const { project, isProjectAdmin, canEdit } = useProject();
  const showsExecutionScreens = useShowsExecutionScreens(project.id);
  // groupへの付与を変えたときにメンバー一覧の実効Roleも更新されるよう、共有する。
  const projectMembers = useProjectMembers(project.id);
  // Service Accountに発行したtokenがProjectのtokenの一覧に出るよう、共有する。
  const serviceAccounts = useServiceAccounts(project.id, isProjectAdmin);
  return (
    <section className="page management-page project-settings-page">
      <PageHeader title={text.settings} eyebrow={project.name} />
      {!showsExecutionScreens && (
        <p className="muted">
          {text.executionScreensHiddenHint}{" "}
          <Link to={settingsSectionPath("computers")}>
            {text.openComputerSettings}
          </Link>
        </p>
      )}
      <PageWithSections
        label={text.projectSettingsContents}
        groups={projectSettingsSectionGroups(isProjectAdmin)}
      >
        {/* 各部分をそれぞれのアンカーで包むので、各部分は目次を知らなくてよい。 */}
        <div className="settings-grid">
          <div id={sectionIds.project} className="page-section-anchor">
            <ProjectSettings
              adminNames={
                projectMembers.members.value &&
                projectAdminNames(projectMembers.members.value)
              }
            />
          </div>
          <div id={sectionIds.usage} className="page-section-anchor">
            <ArtifactUsageSummary projectId={project.id} />
          </div>
        </div>
        {/* 並びは目次（lib/projectSettingsSections.ts）と同じ。Projectそのもの（上の2つ）、
            だれが使えるか、外からの接続、運用（通知・監査ログ・アーカイブ）の順。 */}
        <div className="settings-stack">
          <div id={sectionIds.members} className="page-section-anchor">
            <ProjectMembers projectMembers={projectMembers} />
          </div>
          <div id={sectionIds.groups} className="page-section-anchor">
            <ProjectGroupBindings projectMembers={projectMembers} />
          </div>
          {isProjectAdmin && (
            <div
              id={sectionIds.serviceAccounts}
              className="page-section-anchor"
            >
              <ProjectServiceAccounts access={serviceAccounts} />
            </div>
          )}
          <div id={sectionIds.tokens} className="page-section-anchor">
            <ProjectTokens projectTokens={serviceAccounts.projectTokens} />
          </div>
          <div id={sectionIds.connection} className="page-section-anchor">
            <RecordingConnectionGuide isInProjectSettings />
          </div>
          <div
            id={sectionIds.storageConnections}
            className="page-section-anchor"
          >
            <ProjectStorageConnections
              projectId={project.id}
              canEdit={canEdit}
            />
          </div>
          <div id={sectionIds.datasetShares} className="page-section-anchor">
            <ProjectDatasetShares />
          </div>
          {isProjectAdmin && (
            <div id={sectionIds.notifications} className="page-section-anchor">
              <NotificationSettings />
            </div>
          )}
          {isProjectAdmin && (
            <div id={sectionIds.audit} className="page-section-anchor">
              <ProjectAuditSection />
            </div>
          )}
          {isProjectAdmin && (
            <div id={sectionIds.archive} className="page-section-anchor">
              <ProjectArchiveSection />
            </div>
          )}
        </div>
      </PageWithSections>
    </section>
  );
}
