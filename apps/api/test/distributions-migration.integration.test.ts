import { describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { createHarness, testDatabaseUrl } from './harness.js';
import { applyMigrationsBefore } from './migrationFixtures.js';

const FIRST_PENDING = '081_distributions.sql';

/** 081より前の形の折れ線のパネル（kindが無い）。 */
function legacyPanel(id: string) {
  return {
    id,
    metricKeys: ['loss'],
    xAxis: { kind: 'step' },
    yScale: 'linear',
    smoothing: { kind: 'none', weight: 0 },
    showRange: false,
    layout: { x: 0, y: 0, w: 6, h: 4 },
  };
}

function viewState(panels: unknown[] | null) {
  return {
    version: 1,
    columns: [],
    ...(panels ? { chartPanels: { version: 1, columns: 12, panels } } : {}),
  };
}

describe.skipIf(!testDatabaseUrl)('保存済みのパネルに種類を足す（独立PostgreSQL）', () => {
  it('保存ビューとレポートのバージョンの折れ線のパネルにkind: lineを足し、並びと不変の制約を保つ', async () => {
    const harness = await createHarness({ applyMigrations: false });
    try {
      await applyMigrationsBefore(harness.database, FIRST_PENDING);
      const database = harness.database;
      const {
        rows: [owner],
      } = await database.query<{ userId: string; projectId: string }>(
        `WITH legacy_user AS (
          INSERT INTO users(issuer,subject,email,display_name) VALUES('fixture','legacy','legacy@localhost','Legacy')
          RETURNING id
        ), legacy_project AS (INSERT INTO projects(name) VALUES('Legacy') RETURNING id)
        SELECT legacy_user.id AS "userId", legacy_project.id AS "projectId" FROM legacy_user, legacy_project`,
      );
      const { userId, projectId } = owner!;
      const views: [string, unknown][] = [
        ['two panels', viewState([legacyPanel('loss'), legacyPanel('accuracy')])],
        ['no panels', viewState([])],
        ['no layout', viewState(null)],
      ];
      for (const [name, state] of views)
        await database.query(
          `INSERT INTO saved_views(project_id,owner_user_id,visibility,page,name,state)
          VALUES($1,$2,'private','runs',$3,$4)`,
          [projectId, userId, name, JSON.stringify(state)],
        );
      const markdown = { type: 'markdown', id: 'intro', content: '# 結果' };
      const chartBlock = (id: string) => ({
        type: 'chart',
        id,
        panel: legacyPanel(id),
        runSet: { runIds: [] },
        mode: 'snapshot',
      });
      const {
        rows: [report],
      } = await database.query<{ id: string }>(
        `INSERT INTO reports(project_id,title,current_revision,created_by) VALUES($1,'Legacy',2,$2) RETURNING id`,
        [projectId, userId],
      );
      const reportId = report!.id;
      const revisions: [number, unknown[]][] = [
        [1, [markdown]],
        [2, [markdown, chartBlock('first'), { type: 'markdown', id: 'middle', content: '間' }, chartBlock('second')]],
      ];
      for (const [revision, blocks] of revisions)
        await database.query(
          `INSERT INTO report_revisions(report_id,revision,title,blocks,created_by) VALUES($1,$2,'Legacy',$3,$4)`,
          [reportId, revision, JSON.stringify(blocks), userId],
        );
      const snapshotData = { type: 'chart', runs: [], series: [] };
      await database.query(
        `INSERT INTO report_block_snapshots(report_id,revision,block_id,data,captured_at,captured_revision,size_bytes)
        VALUES($1,2,'first',$2,now(),2,$3)`,
        [reportId, JSON.stringify(snapshotData), JSON.stringify(snapshotData).length],
      );

      await migrate(database);

      const migratedViews = await database.query<{ name: string; state: Record<string, unknown> }>(
        'SELECT name,state FROM saved_views ORDER BY name',
      );
      expect(migratedViews.rows).toEqual([
        { name: 'no layout', state: viewState(null) },
        { name: 'no panels', state: viewState([]) },
        {
          name: 'two panels',
          state: viewState([
            { ...legacyPanel('loss'), kind: 'line' },
            { ...legacyPanel('accuracy'), kind: 'line' },
          ]),
        },
      ]);
      const migratedRevisions = await database.query<{ revision: number; blocks: unknown[] }>(
        'SELECT revision,blocks FROM report_revisions WHERE report_id=$1 ORDER BY revision',
        [reportId],
      );
      const migratedChart = (id: string) => ({
        ...chartBlock(id),
        panel: { ...legacyPanel(id), kind: 'line' },
      });
      expect(migratedRevisions.rows).toEqual([
        { revision: 1, blocks: [markdown] },
        {
          revision: 2,
          blocks: [
            markdown,
            migratedChart('first'),
            { type: 'markdown', id: 'middle', content: '間' },
            migratedChart('second'),
          ],
        },
      ]);
      // 固定したデータはパネルの設定を持たないので、そのまま。
      const snapshots = await database.query<{ data: unknown }>(
        'SELECT data FROM report_block_snapshots WHERE report_id=$1',
        [reportId],
      );
      expect(snapshots.rows).toEqual([{ data: snapshotData }]);

      // 移したあとも、レポートのバージョンとその固定データは更新できない。
      await expect(
        database.query("UPDATE report_revisions SET title='changed' WHERE report_id=$1", [reportId]),
      ).rejects.toMatchObject({ code: '23514' });
      await expect(
        database.query('UPDATE report_block_snapshots SET size_bytes=0 WHERE report_id=$1', [reportId]),
      ).rejects.toMatchObject({ code: '23514' });
    } finally {
      await harness.close();
    }
  });
});
