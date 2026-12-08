import { jsonRequestInit, requestJson } from '@mado/design-system/http';
import type { DatasetVersionStatisticsUpdate } from '@mmt/contracts';
import { datasetVersionSchema } from '@mmt/contracts/schemas';
import { datasetVersionPath, type DatasetVersionLocation } from './datasetContent';

export const datasetVersionStatisticsApi = {
  /** 記録した数を直す。省いた項目は変えず、nullは消す。直したあとのバージョンを返す。 */
  set: (location: DatasetVersionLocation, update: DatasetVersionStatisticsUpdate) =>
    requestJson(`${datasetVersionPath(location)}/statistics`, {
      schema: datasetVersionSchema,
      init: jsonRequestInit('PATCH', update),
    }),
};
