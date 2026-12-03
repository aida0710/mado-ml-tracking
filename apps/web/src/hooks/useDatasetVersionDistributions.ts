import type { DatasetVersion } from '@mmt/contracts';
import { distributionsApi } from '../api/distributions';
import { useQuery } from './useQuery';

/** データセットのバージョンに付けた分布（key順）。 */
export function useDatasetVersionDistributions(version: DatasetVersion) {
  return useQuery({
    key: JSON.stringify(['dataset-version-distributions', version.projectId, version.id]),
    load: (signal) =>
      distributionsApi.datasetVersionDistributions(
        version.projectId,
        { datasetId: version.datasetId, versionId: version.id },
        signal,
      ),
  });
}
