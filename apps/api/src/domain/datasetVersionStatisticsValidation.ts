import { MAX_RECORDED_FILE_COUNT } from '@mmt/contracts';
import { z } from 'zod';

// JSONの整数はzodが安全な整数（2^53未満）に限るので、合計バイト数はbigintの列に収まる。
const fileCountSchema = z.number().int().min(0).max(MAX_RECORDED_FILE_COUNT);
const totalSizeSchema = z.number().int().min(0);
// zodの数は無限大を受け付けないので、DBの列の決まり（0以上の有限の値）と同じになる。
const durationSecondsSchema = z.number().min(0);

/**
 * バージョンの作成（POST .../versions）とOpenLineageの`mmt_datasetVersion`のfacetで受け取る数。
 * 省いたものは記録しない（作成）か変えない（OpenLineageの送り直し）。
 */
export const datasetVersionStatisticsFields = {
  fileCount: fileCountSchema.optional(),
  totalSize: totalSizeSchema.optional(),
  durationSeconds: durationSecondsSchema.optional(),
};

/** 作成のときに送られた数。ファイルの一覧を持つバージョンでは、数は一覧と同じである必要がある。 */
export interface DatasetVersionStatisticsInput {
  fileCount?: number;
  totalSize?: number;
  durationSeconds?: number;
}

/** PATCH .../versions/:v/statistics。省いた項目は変えず、nullは消す。 */
export const datasetVersionStatisticsUpdateSchema = z
  .strictObject({
    fileCount: fileCountSchema.nullable().optional(),
    totalSize: totalSizeSchema.nullable().optional(),
    durationSeconds: durationSecondsSchema.nullable().optional(),
  })
  .refine(
    (update) => Object.keys(update).length > 0,
    'At least one of fileCount, totalSize and durationSeconds is required',
  );
