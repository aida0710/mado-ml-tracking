-- ほかの場所に置いたデータ（'reference'）のバージョンにも、中のファイルの一覧を持たせられるようにする。
-- 一覧を持つ参照のバージョンは、digestが一覧から計算したmanifestのdigest（035と同じ形）と一致し、
-- file_countとtotal_sizeを持つ。一覧を持たない参照のバージョンは今までどおり数を持たない。
ALTER TABLE dataset_versions DROP CONSTRAINT dataset_versions_content_counts;
ALTER TABLE dataset_versions ADD CONSTRAINT dataset_versions_content_counts CHECK (
  (file_count IS NULL) = (total_size IS NULL)
  AND (content_kind = 'reference' OR file_count IS NOT NULL)
);

-- 参照のバージョンの1ファイル。pathはバージョンの中のパス（digestの対象）、uriはそのファイルを
-- 置いた場所（`s3://<bucket>/<key>`など。digestの対象にしないので、写しても同じdigestになる）。
-- file_nameはpathの最後の段で、同じファイルを別の場所へ写したり変換したりした先から、元の
-- バージョンを探すのに使う。
CREATE TABLE dataset_version_reference_files (
  dataset_version_id uuid NOT NULL,
  project_id uuid NOT NULL,
  path text COLLATE "C" NOT NULL CHECK (length(path) BETWEEN 1 AND 1024),
  size bigint NOT NULL CHECK (size >= 0),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  uri text CHECK (length(uri) BETWEEN 1 AND 4000),
  file_name text COLLATE "C" GENERATED ALWAYS AS (regexp_replace(path, '^.*/', '')) STORED,
  PRIMARY KEY (dataset_version_id, path),
  FOREIGN KEY (dataset_version_id, project_id) REFERENCES dataset_versions(id, project_id)
    DEFERRABLE INITIALLY IMMEDIATE
);
CREATE TRIGGER dataset_version_reference_files_immutable BEFORE UPDATE ON dataset_version_reference_files
  FOR EACH ROW EXECUTE FUNCTION reject_version_update();
CREATE INDEX dataset_version_reference_files_name ON dataset_version_reference_files(file_name, project_id);
