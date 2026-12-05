import { displayDatasetVersionName, type RunNames } from '../lib/datasetVersionLabel';

/**
 * バージョン名。`run-<Run id>`と名付けたものはRunの名前で呼び、保存した名前はtitle属性に置く
 * （APIやSDKで指すときに使う）。そのままの名前は等幅で出す。
 */
export function DatasetVersionName({ name, runNames }: { name: string; runNames: RunNames }) {
  const displayName = displayDatasetVersionName(name, runNames);
  if (displayName === name) return <span className="mono">{name}</span>;
  return <span title={name}>{displayName}</span>;
}
