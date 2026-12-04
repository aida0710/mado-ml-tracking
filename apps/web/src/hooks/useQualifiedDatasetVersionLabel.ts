import type { DatasetVersion } from '@mmt/contracts';
import { qualifiedDatasetVersionLabel } from '../lib/datasetVersionLabel';
import { useDatasetVersionRunNames } from './useDatasetVersionRunNames';

/**
 * 選択欄に並べるバージョンの名前（`namespace/name / version`）を作る関数。`versions`のうち
 * `run-<Run id>`と名付けたものはRunの名前を読み、読み終えたらその名前で呼ぶ（それまではidを縮める）。
 */
export function useQualifiedDatasetVersionLabel(
  projectId: string,
  versions: readonly Pick<DatasetVersion, 'version'>[] | undefined,
): (version: Pick<DatasetVersion, 'namespace' | 'name' | 'version'>) => string {
  const runNames = useDatasetVersionRunNames(projectId, (versions ?? []).map((version) => version.version));
  return (version) => qualifiedDatasetVersionLabel(version, runNames);
}
