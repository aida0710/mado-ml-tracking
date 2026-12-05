import type { Dataset, DatasetVersion } from '@mmt/contracts';
import { Link } from 'react-router-dom';
import { useDatasetVersionsById } from '../hooks/useDatasetVersionsById';
import { useDatasetVersionParents } from '../hooks/useDatasetVersionParents';
import { DatasetParentAdditionLink } from './DatasetParentAdditionLink';
import { datasetVersionLabel, type RunNames } from '../lib/datasetVersionLabel';
import { useLocale } from '../i18n/useLocale';

/** 親をバージョン名で示す（別のデータセットなら、そのデータセットの名前も付ける）。 */
export function DatasetVersionParentLinks({
  version,
  loadedVersions,
  datasets,
  runNames,
}: {
  version: DatasetVersion;
  loadedVersions: DatasetVersion[];
  datasets: Dataset[];
  runNames: RunNames;
}) {
  useLocale();
  const parents = useDatasetVersionsById({
    projectId: version.projectId,
    ids: version.parentDatasetVersionIds,
    loadedVersions,
    datasets,
  });
  // 共有元のProjectのバージョンを親にしたものは、親の追記履歴だけがそのProjectを知っている。
  const history = useDatasetVersionParents({
    projectId: version.projectId,
    datasetId: version.datasetId,
    versionId: version.id,
  });
  const otherProjectAdditions = new Map(
    (history.value?.items ?? [])
      .filter((addition) => addition.parentProjectId !== version.projectId)
      .map((addition) => [addition.parentDatasetVersionId, addition]),
  );
  return (
    <>
      {version.parentDatasetVersionIds.map((id) => {
        const otherProjectAddition = otherProjectAdditions.get(id);
        if (otherProjectAddition) return <DatasetParentAdditionLink key={id} addition={otherProjectAddition} />;
        const parent = parents.get(id);
        return (
          <Link
            key={id}
            className={parent ? 'version-link' : 'version-link mono'}
            to={`/projects/${version.projectId}/datasets?version=${id}`}
          >
            {parent ? datasetVersionLabel(parent, version.datasetId, runNames) : id}
          </Link>
        );
      })}
    </>
  );
}
