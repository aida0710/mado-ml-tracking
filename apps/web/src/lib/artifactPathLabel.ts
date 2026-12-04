import { DATASET_FOLDER_UPLOAD_FOLDER_PATTERN, datasetFolderUploadRoot, type Dataset } from '@mmt/contracts';

const uploadFolderPattern = new RegExp(DATASET_FOLDER_UPLOAD_FOLDER_PATTERN);

/**
 * カタログに出すArtifactのパス。データセットに保存したファイル（`datasets/<データセットのid>/
 * [<フォルダのアップロードの開始時刻>/]<データセットの中のパス>`）は、idと開始時刻の代わりに
 * データセットの名前を前に付けたデータセットの中のパスにする。そのほかのパスと、名前の分からない
 * データセットのパスはそのまま。保存したパスはtitle属性などで見せる。
 */
export function artifactPathLabel(path: string, datasets: ReadonlyMap<string, Pick<Dataset, 'name'>>): string {
  const [, datasetId] = path.split('/');
  const dataset = datasetId ? datasets.get(datasetId) : undefined;
  if (!datasetId || !dataset) return path;
  const root = datasetFolderUploadRoot(datasetId);
  if (!path.startsWith(root)) return path;
  const [first, ...rest] = path.slice(root.length).split('/');
  const pathInDataset = rest.length > 0 && uploadFolderPattern.test(first ?? '') ? rest.join('/') : path.slice(root.length);
  return `${dataset.name}/${pathInDataset}`;
}
