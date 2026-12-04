import type { DatasetVersionParentAddition } from '@mmt/contracts';
import { Link } from 'react-router-dom';
import { useQuery } from '../hooks/useQuery';
import { useDatasetVersionRunNames } from '../hooks/useDatasetVersionRunNames';
import { administrationApi } from '../api/administration';
import { datasetParentsTextTemplates } from '../i18n/datasetParents';
import { useLocale } from '../i18n/useLocale';
import { qualifiedDatasetVersionLabel } from '../lib/datasetVersionLabel';

/**
 * あとから足した親のバージョンの「namespace/name / version」。名前は親の追記履歴が持つので、
 * 共有元のProjectに入っていない人にも出せる。リンクは、その人が開けるProjectのときだけ張る。
 */
export function DatasetParentAdditionLink({ addition }: { addition: DatasetVersionParentAddition }) {
  useLocale();
  // AppShellと同じキー。ログイン中の人が開けるProjectの一覧。
  const projects = useQuery({ key: 'projects', load: administrationApi.projects });
  const isOtherProject = addition.parentProjectId !== addition.projectId;
  const canOpen = !isOtherProject || projects.value?.some((project) => project.id === addition.parentProjectId);
  // 親を作ったRunは親のProjectにある。そのProjectを開けない人はRunを読めないので、問い合わせず、
  // Runのidを縮めて出す。
  const runNames = useDatasetVersionRunNames(addition.parentProjectId, canOpen ? [addition.parentVersion] : []);
  const label = qualifiedDatasetVersionLabel(
    {
      namespace: addition.parentDatasetNamespace,
      name: addition.parentDatasetName,
      version: addition.parentVersion,
    },
    runNames,
  );
  return (
    <>
      {canOpen ? (
        <Link
          className="version-link"
          title={addition.parentDatasetVersionId}
          to={`/projects/${addition.parentProjectId}/datasets?version=${addition.parentDatasetVersionId}`}
        >
          {label}
        </Link>
      ) : (
        <span title={addition.parentDatasetVersionId}>{label}</span>
      )}
      {isOtherProject && (
        <span className="muted"> {datasetParentsTextTemplates.otherProject(addition.parentProjectName)}</span>
      )}
    </>
  );
}
