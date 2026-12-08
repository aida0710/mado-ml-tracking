-- バージョンに、ファイル数・合計バイト数とメディアの長さの合計（秒）を記録できるようにする。
-- ファイルの一覧を持たない参照のバージョン（作業中に増えていく、処理の入力・出力の置き場所など）は
-- 数を一覧から計算できないので、送り手が記録し、増えたらあとから直す。記録した数はバージョンの
-- 中身（URI・digest）ではないので、これらの列だけを変える更新は不変の対象から外す。ファイルの一覧を
-- 持つバージョンの数は一覧から計算した値なので、変えられないままにする。
-- 無限大とNaNは長さではない（PostgreSQLではNaNも>= 0を満たすので、上も区切る）。
ALTER TABLE dataset_versions ADD COLUMN duration_seconds double precision
  CHECK (duration_seconds >= 0 AND duration_seconds < 'Infinity'::double precision);

-- 一覧を持たない参照のバージョンは、ファイル数と合計バイト数の片方だけが分かっていてもよい。
ALTER TABLE dataset_versions DROP CONSTRAINT dataset_versions_content_counts;
ALTER TABLE dataset_versions ADD CONSTRAINT dataset_versions_content_counts CHECK (
  content_kind = 'reference' OR (file_count IS NOT NULL AND total_size IS NOT NULL)
);

-- ストレージ接続のID（077）と記録した数だけを変える更新を通す。ほかの列を変える更新と、何も変えない
-- 更新は今までどおり断る。
DROP TRIGGER dataset_versions_immutable ON dataset_versions;
CREATE TRIGGER dataset_versions_immutable BEFORE UPDATE ON dataset_versions FOR EACH ROW
  WHEN (
    (to_jsonb(OLD) - ARRAY['data_catalog_storage_connection_id', 'file_count', 'total_size', 'duration_seconds'])
      IS DISTINCT FROM
      (to_jsonb(NEW) - ARRAY['data_catalog_storage_connection_id', 'file_count', 'total_size', 'duration_seconds'])
    OR (OLD.data_catalog_storage_connection_id, OLD.file_count, OLD.total_size, OLD.duration_seconds)
      IS NOT DISTINCT FROM
      (NEW.data_catalog_storage_connection_id, NEW.file_count, NEW.total_size, NEW.duration_seconds)
  )
  EXECUTE FUNCTION reject_version_update();

-- ファイルの一覧を持つバージョン（'artifacts'と、dataset_version_reference_filesに行のある参照）の
-- ファイル数と合計バイト数を変える更新を断る。一覧の有無は別の表にあり、トリガーのWHENには書けない
-- ので関数で確かめる。WHENで数が変わる更新だけに絞り、ストレージ接続のまとめての付け替えには
-- 一覧を探す手間をかけない。誤りはreject_version_updateと同じ種類（同じ文で始まり、同じERRCODE）。
CREATE FUNCTION reject_listed_dataset_version_count_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.content_kind = 'artifacts'
    OR EXISTS (SELECT 1 FROM dataset_version_reference_files WHERE dataset_version_id = OLD.id) THEN
    RAISE EXCEPTION 'Registry versions are immutable: the file count and total size of a dataset version with a file list are computed from the list'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER dataset_versions_listed_counts_fixed
  BEFORE UPDATE OF file_count, total_size ON dataset_versions FOR EACH ROW
  WHEN (OLD.file_count IS DISTINCT FROM NEW.file_count OR OLD.total_size IS DISTINCT FROM NEW.total_size)
  EXECUTE FUNCTION reject_listed_dataset_version_count_update();
