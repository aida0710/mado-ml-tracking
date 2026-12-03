-- 分布（Distribution）: 1つのkeyの内訳。カテゴリ（ラベル→値）かヒストグラム（区間→値）を、Runの
-- stepごとか、DatasetVersionにkeyごとに1つ記録する。中身の検証（上限、値が有限で0以上、区間が
-- 狭義単調増加）はAPIのdomain（domain/distributions/）が行う。
CREATE TABLE distributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  run_id uuid,
  dataset_version_id uuid,
  key text NOT NULL CHECK (char_length(key) BETWEEN 1 AND 250),
  -- Runの記録だけが持つ。DatasetVersionの記録はNULL。
  step bigint,
  kind text NOT NULL CHECK (kind IN ('categorical','histogram')),
  -- カテゴリだけが持つ値の意味。量（amount）は足し合わせ、評価値（score）は足し合わせない。
  value_type text CHECK (value_type IN ('amount','score')),
  unit text CHECK (unit IS NULL OR char_length(unit) BETWEEN 1 AND 32),
  -- カテゴリは{"categories":[{"label","value"}]}（記録した順）、ヒストグラムは{"edges","values"}。
  content jsonb NOT NULL CHECK (jsonb_typeof(content) = 'object'),
  -- kind・value_type・unit・contentを正規化したJSONのsha256。同じ内容の再送を見分ける。
  content_digest text NOT NULL CHECK (content_digest ~ '^[0-9a-f]{64}$'),
  -- Runは記録した時刻（オフラインの後送りでは元の時刻）、DatasetVersionは付けた時刻。
  timestamp timestamptz NOT NULL,
  created_by uuid NOT NULL REFERENCES users(id) DEFERRABLE INITIALLY IMMEDIATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT distributions_one_source CHECK ((run_id IS NULL) <> (dataset_version_id IS NULL)),
  CONSTRAINT distributions_step_of_source CHECK (
    (run_id IS NOT NULL AND step IS NOT NULL AND step >= 0)
    OR (dataset_version_id IS NOT NULL AND step IS NULL)
  ),
  CONSTRAINT distributions_value_type_of_kind CHECK ((kind = 'categorical') = (value_type IS NOT NULL)),
  FOREIGN KEY (run_id, project_id) REFERENCES runs(id, project_id) DEFERRABLE INITIALLY IMMEDIATE,
  FOREIGN KEY (dataset_version_id, project_id) REFERENCES dataset_versions(id, project_id)
    DEFERRABLE INITIALLY IMMEDIATE
);
-- 1つのRunの同じkeyの同じstepには1つだけ。Runの最新のstepと推移の読み取りもこの索引を使う。
CREATE UNIQUE INDEX distributions_run_key_step ON distributions (run_id, key, step)
  WHERE run_id IS NOT NULL;
-- DatasetVersionにはkeyごとに1つだけ。
CREATE UNIQUE INDEX distributions_dataset_version_key ON distributions (dataset_version_id, key)
  WHERE dataset_version_id IS NOT NULL;

-- 記録は変えない。DatasetVersionの分布は消して付け直す（削除は監査ログに残す）。
CREATE FUNCTION reject_distribution_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Distributions are immutable' USING ERRCODE = '23514'; END;
$$;
CREATE TRIGGER distributions_immutable BEFORE UPDATE ON distributions
  FOR EACH ROW EXECUTE FUNCTION reject_distribution_change();

-- グラフのパネルの設定（ChartPanelConfig）は、メトリクスの折れ線（kind: line）と分布
-- （kind: distribution）のunionになった。保存済みのパネルはすべて折れ線なので"kind":"line"を足す。
-- パネルの並びは保つ。
UPDATE saved_views SET state = jsonb_set(
  state,
  '{chartPanels,panels}',
  (SELECT COALESCE(jsonb_agg(panel || '{"kind":"line"}'::jsonb ORDER BY position), '[]'::jsonb)
    FROM jsonb_array_elements(state -> 'chartPanels' -> 'panels') WITH ORDINALITY AS stored(panel, position))
)
WHERE jsonb_typeof(state -> 'chartPanels' -> 'panels') = 'array';

-- レポートのバージョンは不変で、更新はtrigger（055で作り直したBEFORE UPDATEだけのもの）が拒む。
-- データの形を移すだけで中身は変えないので、この更新の間だけ外して戻す。DELETEを決める
-- report_revisions_keptには触れない。
ALTER TABLE report_revisions DISABLE TRIGGER report_revisions_immutable;
UPDATE report_revisions SET blocks = (
  SELECT COALESCE(
    jsonb_agg(
      CASE WHEN block ->> 'type' = 'chart'
        THEN jsonb_set(block, '{panel}', (block -> 'panel') || '{"kind":"line"}'::jsonb)
        ELSE block END
      ORDER BY position),
    '[]'::jsonb)
  FROM jsonb_array_elements(blocks) WITH ORDINALITY AS stored(block, position)
)
WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(blocks) AS stored(block) WHERE block ->> 'type' = 'chart');
ALTER TABLE report_revisions ENABLE TRIGGER report_revisions_immutable;
-- report_block_snapshots.dataはグラフの描くデータ（Runの名前と系列かグループ）だけで、パネルの設定を
-- 持たないので移さない。
