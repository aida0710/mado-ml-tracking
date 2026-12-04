import { describe, expect, it } from 'vitest';
import type { Run } from '@mmt/contracts';
import { migrate } from '../src/db/migrate.js';
import { createHarness, entity, request, testDatabaseUrl, type Harness } from './harness.js';
import { projectFixture } from './fixtures.js';
import { applyMigrationsBefore } from './migrationFixtures.js';

const REMOVE_MLFLOW_MIGRATION = '082_remove_mlflow_compat.sql';

/** 082の前まで当てたスキーマに、今のアプリケーションでProjectとRunを作る。 */
async function harnessBeforeRemoval() {
  const harness = await createHarness({ applyMigrations: false });
  await applyMigrationsBefore(harness.database, REMOVE_MLFLOW_MIGRATION);
  const fixture = await projectFixture(harness);
  async function createRun(name: string, tags: Record<string, string> = {}): Promise<Run> {
    return entity<Run>(
      await request(harness.app, `${fixture.basePath}/runs`, {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { experimentId: fixture.experiment.id, name, kind: 'training', tags },
      }),
    );
  }
  return { harness, fixture, createRun };
}

async function appliedRemoval(harness: Harness): Promise<boolean> {
  const applied = await harness.database.query('SELECT 1 FROM schema_migrations WHERE name=$1', [
    REMOVE_MLFLOW_MIGRATION,
  ]);
  return applied.rows.length === 1;
}

async function existingRelations(harness: Harness, names: string[]): Promise<string[]> {
  const found = await harness.database.query<{ name: string }>(
    'SELECT name FROM unnest($1::text[]) AS name WHERE to_regclass(name) IS NOT NULL ORDER BY name',
    [names],
  );
  return found.rows.map((row) => row.name);
}

async function existingColumns(harness: Harness, table: string, names: string[]): Promise<string[]> {
  const found = await harness.database.query<{ column_name: string }>(
    `SELECT column_name FROM information_schema.columns
    WHERE table_schema=current_schema() AND table_name=$1 AND column_name=ANY($2::text[])
    ORDER BY column_name`,
    [table, names],
  );
  return found.rows.map((row) => row.column_name);
}

describe.skipIf(!testDatabaseUrl)('MLflow互換APIの表と列を消す移行（独立PostgreSQL）', () => {
  it('MLflowの記録が残っていると「MLflow records remain」で止まり、消してからやり直すと通る', async () => {
    const { harness, fixture, createRun } = await harnessBeforeRemoval();
    try {
      const run = await createRun('Logged with MLflow');
      await harness.database.query(
        'INSERT INTO mlflow_run_model_inputs(project_id,run_id,model_id) VALUES($1,$2,$3)',
        [fixture.project.id, run.id, 'm-logged'],
      );
      await harness.database.query(
        `UPDATE runs SET recorded_parameters='{"lr":"0.1"}'::jsonb WHERE id=$1`,
        [run.id],
      );

      const stopped = migrate(harness.database);
      await expect(stopped).rejects.toThrow('MLflow records remain');
      await expect(stopped).rejects.toThrow('mlflow_run_model_inputs');
      await expect(stopped).rejects.toThrow('runs (recorded_parameters)');
      // migrationは1つのtransactionなので、止まったときは何も変わらない。
      expect(await appliedRemoval(harness)).toBe(false);
      expect(
        (await harness.database.query('SELECT model_id FROM mlflow_run_model_inputs')).rows,
      ).toEqual([{ model_id: 'm-logged' }]);

      await harness.database.query('DELETE FROM mlflow_run_model_inputs');
      await harness.database.query(`UPDATE runs SET recorded_parameters='{}'::jsonb`);
      await migrate(harness.database);
      expect(await appliedRemoval(harness)).toBe(true);
      expect(await existingRelations(harness, ['mlflow_run_model_inputs'])).toEqual([]);
    } finally {
      await harness.close();
    }
  });

  it('記録が無ければ通り、作成者と違うmlflow_user_idだけをmlflow.user_idのtagに移して列と表を消す', async () => {
    const { harness, fixture, createRun } = await harnessBeforeRemoval();
    try {
      const byCreator = await createRun('Same user');
      const byOtherUser = await createRun('Other user', { team: 'speech' });
      const withoutUser = await createRun('No user');
      await harness.database.query(
        'UPDATE runs SET mlflow_managed=true,mlflow_user_id=created_by::text WHERE id=$1',
        [byCreator.id],
      );
      await harness.database.query(
        "UPDATE runs SET mlflow_managed=true,mlflow_user_id='alice' WHERE id=$1",
        [byOtherUser.id],
      );

      await migrate(harness.database);

      const tagsOf = async (runId: string) =>
        (
          await entity<Run>(
            await request(harness.app, `${fixture.basePath}/runs/${runId}`, {
              cookie: fixture.viewer.cookie,
            }),
            200,
          )
        ).tags;
      expect(await tagsOf(byCreator.id)).toEqual({});
      expect(await tagsOf(byOtherUser.id)).toEqual({ team: 'speech', 'mlflow.user_id': 'alice' });
      expect(await tagsOf(withoutUser.id)).toEqual({});

      expect(
        await existingColumns(harness, 'runs', [
          'mlflow_managed',
          'mlflow_user_id',
          'recorded_parameters',
          'lifecycle_stage',
        ]),
      ).toEqual(['lifecycle_stage']);
      expect(await existingColumns(harness, 'experiments', ['artifact_location', 'tags'])).toEqual([
        'tags',
      ]);
      expect(
        await existingRelations(harness, [
          'mlflow_datasets',
          'mlflow_logged_models',
          'mlflow_registered_model_metadata',
          'mlflow_artifact_paths',
          'mlflow_experiments_lifecycle',
          'mlflow_runs_lifecycle',
          'experiments_lifecycle',
          'runs_lifecycle',
        ]),
      ).toEqual(['experiments_lifecycle', 'runs_lifecycle']);
    } finally {
      await harness.close();
    }
  });
});
