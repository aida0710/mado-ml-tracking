-- MLflow互換のAPIを消したので、MLflowだけが書いていた表と列を消す。MLflowで記録したRunの
-- パラメータ・メトリクス・タグは、もとからネイティブの列（runs.parameters・metrics・runs.tags）
-- にあるので残る。
--
-- MLflowの表に行が残っている（MLflowで登録モデル・データセットの入力・logged modelなどを記録
-- した）ときは、黙って消さずにここで止める。その記録が要るなら、この版に上げる前に控えを取る。
-- 要らないなら行を消してからやり直す。履歴の記録（model_alias_events・run_resume_events・
-- artifact_deletionsのsource/originの'mlflow'）は、過去の出来事なのでそのまま残す。
DO $$
DECLARE
  remaining text;
BEGIN
  SELECT string_agg(name, ', ') INTO remaining FROM (
    SELECT 'mlflow_datasets' AS name WHERE EXISTS (SELECT 1 FROM mlflow_datasets)
    UNION ALL SELECT 'mlflow_run_dataset_inputs' WHERE EXISTS (SELECT 1 FROM mlflow_run_dataset_inputs)
    UNION ALL SELECT 'mlflow_run_model_inputs' WHERE EXISTS (SELECT 1 FROM mlflow_run_model_inputs)
    UNION ALL SELECT 'mlflow_run_model_outputs' WHERE EXISTS (SELECT 1 FROM mlflow_run_model_outputs)
    UNION ALL SELECT 'mlflow_logged_models' WHERE EXISTS (SELECT 1 FROM mlflow_logged_models)
    UNION ALL SELECT 'mlflow_logged_model_metrics' WHERE EXISTS (SELECT 1 FROM mlflow_logged_model_metrics)
    UNION ALL SELECT 'mlflow_registered_model_metadata' WHERE EXISTS (SELECT 1 FROM mlflow_registered_model_metadata)
    UNION ALL SELECT 'mlflow_model_version_metadata' WHERE EXISTS (SELECT 1 FROM mlflow_model_version_metadata)
    UNION ALL SELECT 'mlflow_artifact_paths' WHERE EXISTS (SELECT 1 FROM mlflow_artifact_paths)
    -- MLflowが索引したメディアとcheckpoint、MLflowのmanifestで守っていたモデルのファイルは、
    -- 消すとArtifactの参照が外れて削除できるようになる。
    UNION ALL SELECT 'run_media (source mlflow)' WHERE EXISTS (SELECT 1 FROM run_media WHERE source='mlflow')
    UNION ALL SELECT 'run_checkpoints (source mlflow)' WHERE EXISTS (SELECT 1 FROM run_checkpoints WHERE source='mlflow')
    UNION ALL SELECT 'model_versions (metadata.mlflow)' WHERE EXISTS (SELECT 1 FROM model_versions WHERE metadata ? 'mlflow')
    -- MLflowのlog_paramで記録したパラメータ。ネイティブのパラメータとは別の列にあり、検索では
    -- こちらが勝っていた。合わせ方を決められないので止める。
    UNION ALL SELECT 'runs (recorded_parameters)' WHERE EXISTS (SELECT 1 FROM runs WHERE recorded_parameters <> '{}')
    -- 送っている途中か、Artifactにしている途中のMLflowのmultipartのアップロード。終わるか期限が
    -- 切れるのを待つ。
    UNION ALL SELECT 'artifact_uploads (open or verifying MLflow sessions)'
      WHERE EXISTS (SELECT 1 FROM artifact_uploads
        WHERE owner_kind IS NOT NULL AND status IN ('open','verifying'))
  ) found;
  IF remaining IS NOT NULL THEN
    RAISE EXCEPTION 'MLflow records remain: %', remaining
      USING HINT = 'Back up these MLflow records if you need them, remove them, and run the migration again.';
  END IF;
END;
$$;

-- MLflowのクライアントが指定したuser_idは、作成者と違うときだけタグに残す。
UPDATE runs SET tags = tags || jsonb_build_object('mlflow.user_id', mlflow_user_id)
WHERE mlflow_user_id IS NOT NULL AND mlflow_user_id <> created_by::text;

DROP TABLE mlflow_model_version_metadata;
DROP TABLE mlflow_registered_model_metadata;
DROP TABLE mlflow_logged_model_metrics;
DROP TABLE mlflow_logged_models;
DROP TABLE mlflow_run_model_outputs;
DROP TABLE mlflow_run_model_inputs;
DROP TABLE mlflow_run_dataset_inputs;
DROP TABLE mlflow_datasets;
DROP TABLE mlflow_artifact_paths;
DROP FUNCTION reject_deleted_mlflow_path_artifact();

ALTER TABLE runs
  DROP COLUMN mlflow_managed,
  DROP COLUMN mlflow_user_id,
  DROP COLUMN recorded_parameters;
-- metrics_mlflow_retryの索引は、列と一緒に消える。
ALTER TABLE metrics
  DROP COLUMN mlflow_logged,
  DROP COLUMN mlflow_model_id,
  DROP COLUMN mlflow_dataset_name,
  DROP COLUMN mlflow_dataset_digest;
-- experiments.tagsは、MLflowから移した実験の元のidを持つ行があるので残す。
ALTER TABLE experiments DROP COLUMN artifact_location;
-- lifecycle_stageは残すので、索引の名前からmlflowを外す。
ALTER INDEX mlflow_experiments_lifecycle RENAME TO experiments_lifecycle;
ALTER INDEX mlflow_runs_lifecycle RENAME TO runs_lifecycle;

-- MLflowのmultipartのセッション。終わっていて大きさの無いもの（中止・期限切れ）はArtifactを
-- 作っていないので、partの記録ごと消す。保存先に残ったアップロードはsweeperが中止する。
DELETE FROM artifact_upload_parts WHERE upload_id IN (
  SELECT id FROM artifact_uploads
  WHERE owner_kind IS NOT NULL AND (expected_size IS NULL OR part_size IS NULL));
DELETE FROM artifact_uploads
WHERE owner_kind IS NOT NULL AND (expected_size IS NULL OR part_size IS NULL);
-- artifact_uploads_mlflow_sessionとartifact_uploads_sizes_knownの検査は、列と一緒に消える。
ALTER TABLE artifact_uploads
  DROP COLUMN part_token_hash,
  DROP COLUMN owner_kind,
  DROP COLUMN owner_id,
  ALTER COLUMN expected_size SET NOT NULL,
  ALTER COLUMN part_size SET NOT NULL;

-- メディアとcheckpointは、ネイティブのAPIで登録したものだけになった。
ALTER TABLE run_media DROP CONSTRAINT run_media_source_check,
  ADD CONSTRAINT run_media_source_check CHECK (source = 'native');
ALTER TABLE run_checkpoints DROP CONSTRAINT run_checkpoints_source_check,
  ADD CONSTRAINT run_checkpoints_source_check CHECK (source = 'native');

-- checkpointは作った時点でファイルが決まる。ファイルを足せたのはMLflowのcheckpointだけだった。
CREATE OR REPLACE FUNCTION guard_run_checkpoint_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    RAISE EXCEPTION 'Run checkpoints cannot be deleted' USING ERRCODE='23514';
  END IF;
  IF NEW.id<>OLD.id OR NEW.project_id<>OLD.project_id OR NEW.run_id<>OLD.run_id
    OR NEW.step<>OLD.step OR NEW.source<>OLD.source OR NEW.metadata<>OLD.metadata
    OR NEW.created_at<>OLD.created_at THEN
    RAISE EXCEPTION 'Run checkpoints are immutable' USING ERRCODE='23514';
  END IF;
  IF NEW.retained AND NOT OLD.retained THEN
    RAISE EXCEPTION 'A hidden Run checkpoint cannot be retained again' USING ERRCODE='23514';
  END IF;
  IF NEW.artifact_ids IS DISTINCT FROM OLD.artifact_ids OR NEW.manifest IS DISTINCT FROM OLD.manifest THEN
    RAISE EXCEPTION 'Run checkpoint files are final' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP FUNCTION run_checkpoint_is_final(uuid, timestamptz);

-- モデルバージョンがArtifactを指すのは、artifact_idだけになった。
CREATE OR REPLACE FUNCTION reject_deleted_model_version_artifacts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM reject_deleted_artifact_references(array_remove(ARRAY[NEW.artifact_id], NULL));
  RETURN NEW;
END;
$$;
