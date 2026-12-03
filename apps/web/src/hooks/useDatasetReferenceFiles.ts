import { datasetContentApi, type DatasetVersionLocation } from '../api/datasetContent';
import { useCursorPages } from './useCursorPages';

// 1画面分。取得の1日分のバージョンは数千件あるので、全部は読まない。
export const DATASET_REFERENCE_FILE_PAGE_SIZE = 200;

/** 参照のバージョンが持つファイルの一覧を、ページごとに読む。 */
export function useDatasetReferenceFiles(location: DatasetVersionLocation) {
  return useCursorPages(`${location.projectId}:dataset-reference-files:${location.versionId}`, (cursor, signal) =>
    datasetContentApi.referenceFiles(location, { limit: DATASET_REFERENCE_FILE_PAGE_SIZE, cursor }, signal),
  );
}
