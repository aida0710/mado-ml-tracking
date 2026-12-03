-- Projectのデータセットを、別のProjectの来歴から使えるようにする共有。共有元（project_id）の
-- 管理者が決める。共有先（shared_with_project_id）で動く人とtokenは、共有元のバージョンを
-- ファイルの名前で探し、あとから足す親にできる。Projectに縛られたtokenは別のProjectを読めない
-- ので、取得と前処理のように別々のProjectで動く処理をつなぐには、この明示の共有が要る。
CREATE TABLE project_dataset_shares (
  project_id uuid NOT NULL REFERENCES projects(id),
  shared_with_project_id uuid NOT NULL REFERENCES projects(id),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, shared_with_project_id),
  CHECK (project_id <> shared_with_project_id)
);
CREATE INDEX project_dataset_shares_shared_with ON project_dataset_shares(shared_with_project_id);

-- あとから足す親は、共有元のProjectのバージョンも指せる。今までの行は同じProjectの親。
ALTER TABLE dataset_version_parent_additions ADD COLUMN parent_project_id uuid;
ALTER TABLE dataset_version_parent_additions DISABLE TRIGGER immutable_dataset_parent_additions;
UPDATE dataset_version_parent_additions SET parent_project_id = project_id;
ALTER TABLE dataset_version_parent_additions ENABLE TRIGGER immutable_dataset_parent_additions;
ALTER TABLE dataset_version_parent_additions ALTER COLUMN parent_project_id SET NOT NULL;
ALTER TABLE dataset_version_parent_additions
  DROP CONSTRAINT dataset_version_parent_additi_parent_dataset_version_id_pr_fkey;
ALTER TABLE dataset_version_parent_additions
  ADD CONSTRAINT dataset_version_parent_additions_parent_version
  FOREIGN KEY (parent_dataset_version_id, parent_project_id) REFERENCES dataset_versions(id, project_id)
  DEFERRABLE INITIALLY IMMEDIATE;
DROP INDEX dataset_parent_additions_parent;
CREATE INDEX dataset_parent_additions_parent
  ON dataset_version_parent_additions(parent_project_id, parent_dataset_version_id);

-- 来歴の記録は消さないが、親のProjectをpurgeしたときは、そのバージョンを指す共有先の行も消す
-- （親のバージョンが無くなるので、外部キーを保てない）。
CREATE FUNCTION reject_dataset_parent_addition_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF project_is_purged(OLD.project_id) OR project_is_purged(OLD.parent_project_id) THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'dataset_version_parent_additions rows can only be deleted by purging their Project'
    USING ERRCODE = '23514';
END;
$$;
DROP TRIGGER dataset_parent_additions_kept ON dataset_version_parent_additions;
CREATE TRIGGER dataset_parent_additions_kept BEFORE DELETE ON dataset_version_parent_additions
  FOR EACH ROW EXECUTE FUNCTION reject_dataset_parent_addition_delete();
