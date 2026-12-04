import { Link } from 'react-router-dom';
import type { Artifact, ArtifactReferences, Dataset } from '@mmt/contracts';
import { folderOfUploadPath } from '../lib/datasetFolderResume';
import { shortRunId } from '../lib/format';
import { modelVersionPath } from '../lib/modelVersionPath';
import { displayDatasetVersionName, type RunNames } from '../lib/datasetVersionLabel';
import { useLocale } from '../i18n/useLocale';
import { text } from '../i18n/catalog';
import { artifactsTextTemplates } from '../i18n/artifacts';

// 表のセルでは先頭のいくつかの所属先でファイルを十分に見分けられる。すべては詳細に並べる。
const SHOWN_OWNER_LIMIT = 2;

/**
 * カタログの行が何に属するかを示すリンク。Runか、Runの無いファイルなら、そのファイルを含む
 * データセットのバージョン、モデルバージョン、コードバージョン。フォルダのアップロードがバージョンに
 * ならなかったデータセットのファイルも、そのデータセットを示すので、行き止まりにならない。
 */
export function ArtifactOwnerCell({
  artifact,
  runNames,
  references,
  areReferencesChecked,
  datasets,
}: {
  artifact: Artifact;
  /** Projectの新しいRunの名前。Runの欄と、`run-<Run id>`と名付けたバージョンの名前に使う。 */
  runNames: RunNames;
  references: ArtifactReferences | undefined;
  /** ファイルの参照を読み込む間はfalse。どこにも属さないとはまだ分からない。 */
  areReferencesChecked: boolean;
  datasets: ReadonlyMap<string, Dataset>;
}) {
  useLocale();
  const base = `/projects/${encodeURIComponent(artifact.projectId)}`;
  if (artifact.runId)
    return (
      <Link to={`${base}/runs/${artifact.runId}?tab=artifacts`}>
        {runNames.get(artifact.runId) ?? shortRunId(artifact.runId)}
      </Link>
    );
  if (!areReferencesChecked) return <span className="muted">{text.loading}</span>;
  const owners = [
    ...(references?.datasetVersions ?? []).map((version) => (
      <Link key={`dataset:${version.id}`} to={`${base}/datasets?id=${version.datasetId}&version=${version.id}`}>
        {artifactsTextTemplates.artifactDatasetOwner(version.datasetName)} /{' '}
        {displayDatasetVersionName(version.version, runNames)}
      </Link>
    )),
    ...(references?.modelVersions ?? []).map((version) => (
      <Link key={`model:${version.id}`} to={modelVersionPath(artifact.projectId, { modelId: version.modelId, versionId: version.id })}>
        {version.modelName} / {version.version}
      </Link>
    )),
    ...(references?.codeVersions ?? []).map((version) => (
      <Link key={`code:${version.id}`} to={`${base}/codes?version=${version.id}`}>
        {version.codeName} / {version.version}
      </Link>
    )),
  ];
  if (owners.length)
    return (
      <span className="artifact-owner-links">
        {owners.slice(0, SHOWN_OWNER_LIMIT)}
        {owners.length > SHOWN_OWNER_LIMIT && <span className="muted">+{owners.length - SHOWN_OWNER_LIMIT}</span>}
      </span>
    );
  const dataset = datasetOfUnfinishedUpload(artifact.path, datasets);
  if (dataset)
    return (
      <span className="artifact-owner-links">
        <Link to={`${base}/datasets?id=${dataset.id}`}>{artifactsTextTemplates.artifactDatasetOwner(dataset.name)}</Link>
        <span className="muted">{text.artifactUnfinishedFolderUpload}</span>
      </span>
    );
  return <span className="muted">{text.artifactNoRun}</span>;
}

/** パスがフォルダのアップロードのものなら、そのアップロードでこのファイルを保存したデータセット。 */
function datasetOfUnfinishedUpload(path: string, datasets: ReadonlyMap<string, Dataset>): Dataset | null {
  const [, datasetId] = path.split('/');
  const dataset = datasetId ? datasets.get(datasetId) : undefined;
  return dataset && folderOfUploadPath(path, dataset.id) ? dataset : null;
}
