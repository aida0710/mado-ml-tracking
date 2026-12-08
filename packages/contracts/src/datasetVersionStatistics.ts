/**
 * PATCH /projects/:p/datasets/:id/versions/:v/statistics の本文。省いた項目は変えず、nullは消す。
 * 少なくとも1つの項目が要る。ファイルの一覧を持つバージョンのfileCountとtotalSizeは一覧から決まる
 * ので、今と違う値は409 `dataset_version_counts_fixed`。durationSecondsはどのバージョンでも直せる。
 * 作業中に増えていく参照のバージョン（キャンペーンの入力・出力の置き場所など）の数を追いかけるのに使う。
 */
export interface DatasetVersionStatisticsUpdate {
  fileCount?: number | null;
  totalSize?: number | null;
  durationSeconds?: number | null;
}

/** 記録できるfileCountの最大。DBの列（integer）に入る範囲。 */
export const MAX_RECORDED_FILE_COUNT = 2_147_483_647;
