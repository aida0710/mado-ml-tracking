import type {
  AuditEvent,
  AuditEventPage,
  ComputeTargetDetails,
  LauncherCreated,
  Project,
  TokenSummary,
} from '@mmt/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { hashSecret } from '../src/auth/secrets.js';
import { writeAuditEvent } from '../src/repositories/auditRepository.js';
import { projectFixture } from './fixtures.js';
import { createHarness, entity, request, testDatabaseUrl, type Harness } from './harness.js';
import { siteTargetInput, TEST_JOB_SHELL } from './siteFixtures.js';

describe.skipIf(!testDatabaseUrl)('監査ログの記録と参照（独立PostgreSQL）', () => {
  let harness: Harness;
  let fixture: Awaited<ReturnType<typeof projectFixture>>;
  beforeAll(async () => {
    harness = await createHarness();
  });
  beforeEach(async () => {
    await harness.reset();
    fixture = await projectFixture(harness);
  });
  afterAll(async () => {
    await harness?.close();
  });

  async function storedEvents(action: string): Promise<AuditEvent[]> {
    const page = await entity<AuditEventPage>(
      await request(harness.app, `/api/audit-events?action=${action}&limit=200`, {
        cookie: fixture.administrator.cookie,
      }),
      200,
    );
    return page.items;
  }

  async function mintToken(
    cookie: string,
    body: {
      name: string;
      kind?: string;
      projectId?: string;
      scopes: string[];
      expiresAt?: string;
    },
  ) {
    return entity<{ token: string; item: TokenSummary }>(
      await request(harness.app, '/api/tokens', {
        method: 'POST',
        cookie,
        body: { ...body },
      }),
    );
  }

  async function createOtherProject(): Promise<Project> {
    return entity<Project>(
      await request(harness.app, '/api/projects', {
        method: 'POST',
        cookie: fixture.outsider.cookie,
        body: { name: 'Other Project' },
      }),
    );
  }

  it('role変更でproject.member.setが1件増え、旧roleと新roleを残す', async () => {
    const before = await storedEvents('project.member.set');
    await entity(
      await request(
        harness.app,
        `${fixture.basePath}/members/${fixture.viewer.userId}`,
        { method: 'PUT', cookie: fixture.administrator.cookie, body: { role: 'editor' } },
      ),
      200,
    );
    const after = await storedEvents('project.member.set');
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]).toMatchObject({
      actorType: 'user',
      actorUserId: fixture.administrator.userId,
      outcome: 'success',
      resourceType: 'project_member',
      resourceId: fixture.viewer.userId,
      projectId: fixture.project.id,
      details: { userId: fixture.viewer.userId, previousRole: 'viewer', role: 'editor' },
    });
  });

  it('token発行と失効で1件ずつ増え、detailsにtoken原文もhashも入らない', async () => {
    // 既定の有効期限の上限（365日）に収まる。
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const minted = await mintToken(fixture.administrator.cookie, {
      name: 'Audit CI',
      projectId: fixture.project.id,
      scopes: ['runs:write'],
      expiresAt,
    });
    const created = await storedEvents('token.create');
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      outcome: 'success',
      resourceType: 'api_token',
      resourceId: minted.item.id,
      projectId: fixture.project.id,
      details: {
        name: 'Audit CI',
        scopes: ['runs:write'],
        expiresAt,
        ownerType: 'user',
      },
    });

    const revoked = await request(harness.app, `/api/tokens/${minted.item.id}`, {
      method: 'DELETE',
      cookie: fixture.administrator.cookie,
    });
    expect(revoked.status).toBe(204);
    const revocations = await storedEvents('token.revoke');
    expect(revocations).toHaveLength(1);
    expect(revocations[0]).toMatchObject({
      outcome: 'success',
      resourceId: minted.item.id,
      projectId: fixture.project.id,
      details: { ownerUserId: fixture.administrator.userId, name: 'Audit CI' },
    });

    const stored = await harness.database.query<{ details: string }>(
      "SELECT details::text AS details FROM audit_events WHERE action LIKE 'token.%'",
    );
    for (const row of stored.rows) {
      expect(row.details).not.toContain(minted.token);
      expect(row.details).not.toContain(hashSecret(minted.token));
    }
  });

  it('業務transactionがcommit前に失敗するとrole変更も監査も残らない', async () => {
    // membershipと監査の行をどちらも書いたあと、遅延トリガーがCOMMITの時点で失敗する。
    await harness.database.query(`CREATE FUNCTION fail_commit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'commit failure'; END; $$`);
    await harness.database.query(`CREATE CONSTRAINT TRIGGER fail_member_commit AFTER INSERT ON audit_events
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.action='project.member.set')
      EXECUTE FUNCTION fail_commit()`);
    try {
      const response = await request(
        harness.app,
        `${fixture.basePath}/members/${fixture.viewer.userId}`,
        { method: 'PUT', cookie: fixture.administrator.cookie, body: { role: 'admin' } },
      );
      expect(response.status).toBeGreaterThanOrEqual(500);
    } finally {
      await harness.database.query('DROP TRIGGER fail_member_commit ON audit_events');
      await harness.database.query('DROP FUNCTION fail_commit()');
    }
    const role = await harness.database.query<{ role: string }>(
      'SELECT role FROM project_members WHERE project_id=$1 AND user_id=$2',
      [fixture.project.id, fixture.viewer.userId],
    );
    expect(role.rows[0]!.role).toBe('viewer');
    const events = await storedEvents('project.member.set');
    expect(events.filter((event) => event.details.role === 'admin')).toHaveLength(0);
  });

  it('権限不足と最後の管理者の降格はdeniedとして記録し、業務の変更は残さない', async () => {
    const forbidden = await request(
      harness.app,
      `${fixture.basePath}/members/${fixture.editor.userId}`,
      { method: 'PUT', cookie: fixture.viewer.cookie, body: { role: 'admin' } },
    );
    expect(forbidden.status).toBe(403);
    const lastAdmin = await request(
      harness.app,
      `${fixture.basePath}/members/${fixture.administrator.userId}`,
      { method: 'PUT', cookie: fixture.administrator.cookie, body: { role: 'viewer' } },
    );
    expect(lastAdmin.status).toBe(409);

    const denied = (await storedEvents('project.member.set')).filter(
      (event) => event.outcome === 'denied',
    );
    expect(denied).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: fixture.viewer.userId,
          projectId: fixture.project.id,
          details: { userId: fixture.editor.userId, role: 'admin', code: 'project_forbidden' },
        }),
        expect.objectContaining({
          actorUserId: fixture.administrator.userId,
          details: { userId: fixture.administrator.userId, role: 'viewer', code: 'conflict' },
        }),
      ]),
    );
    expect(denied).toHaveLength(2);
  });

  it('tokens:manageの無いtokenからの発行と他人のtokenの失効はdeniedとして記録する', async () => {
    const adminToken = await mintToken(fixture.administrator.cookie, {
      name: 'Admin automation',
      projectId: fixture.project.id,
      scopes: ['admin'],
    });
    const fromToken = await request(harness.app, '/api/tokens', {
      method: 'POST',
      token: adminToken.token,
      body: { name: 'Nested', scopes: ['read'] },
    });
    expect(fromToken.status).toBe(403);
    const personal = await mintToken(fixture.administrator.cookie, {
      name: 'Personal read',
      scopes: ['read'],
    });
    const otherUser = await request(harness.app, `/api/tokens/${personal.item.id}`, {
      method: 'DELETE',
      cookie: fixture.editor.cookie,
    });
    expect(otherUser.status).toBe(403);

    expect(
      (await storedEvents('token.create')).filter((event) => event.outcome === 'denied'),
    ).toEqual([
      expect.objectContaining({
        actorType: 'token',
        actorTokenId: adminToken.item.id,
        details: expect.objectContaining({ name: 'Nested', code: 'scope_required' }),
      }),
    ]);
    expect(
      (await storedEvents('token.revoke')).filter((event) => event.outcome === 'denied'),
    ).toEqual([
      expect.objectContaining({
        actorUserId: fixture.editor.userId,
        resourceId: personal.item.id,
        details: expect.objectContaining({ code: 'token_forbidden', ownerType: 'user' }),
      }),
    ]);
  });

  it('Project一覧はProject adminだけが読め、viewer・editor・他Projectの管理者は403', async () => {
    const other = await createOtherProject();
    const path = `${fixture.basePath}/audit-events`;
    for (const cookie of [fixture.viewer.cookie, fixture.editor.cookie, fixture.outsider.cookie]) {
      expect((await request(harness.app, path, { cookie })).status).toBe(403);
    }
    await entity(
      await request(harness.app, `/api/projects/${other.id}/members/${fixture.editor.userId}`, {
        method: 'PUT',
        cookie: fixture.outsider.cookie,
        body: { role: 'viewer' },
      }),
      200,
    );
    const page = await entity<AuditEventPage>(
      await request(harness.app, path, { cookie: fixture.administrator.cookie }),
      200,
    );
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((event) => event.projectId === fixture.project.id)).toBe(true);
    const otherPage = await entity<AuditEventPage>(
      await request(harness.app, `/api/projects/${other.id}/audit-events`, {
        cookie: fixture.outsider.cookie,
      }),
      200,
    );
    // 新しい順。roleの変更、次にProjectの作成。
    expect(otherPage.items.map(({ projectId, action }) => ({ projectId, action }))).toEqual([
      { projectId: other.id, action: 'project.member.set' },
      { projectId: other.id, action: 'project.create' },
    ]);
  });

  it('全体一覧はglobal adminのsessionだけが読め、Project限定tokenとProject adminは403', async () => {
    const other = await createOtherProject();
    expect(
      (await request(harness.app, '/api/audit-events', { cookie: fixture.outsider.cookie })).status,
    ).toBe(403);
    const projectToken = await mintToken(fixture.administrator.cookie, {
      name: 'Project admin token',
      projectId: fixture.project.id,
      scopes: ['admin'],
    });
    expect(
      (await request(harness.app, '/api/audit-events', { token: projectToken.token })).status,
    ).toBe(403);
    const projectPage = await entity<AuditEventPage>(
      await request(harness.app, `${fixture.basePath}/audit-events`, {
        token: projectToken.token,
      }),
      200,
    );
    expect(projectPage.items.length).toBeGreaterThan(0);
    expect(
      (
        await request(harness.app, `/api/projects/${other.id}/audit-events`, {
          token: projectToken.token,
        })
      ).status,
    ).toBe(403);

    await entity(
      await request(harness.app, `/api/projects/${other.id}/members/${fixture.viewer.userId}`, {
        method: 'PUT',
        cookie: fixture.outsider.cookie,
        body: { role: 'viewer' },
      }),
      200,
    );
    const all = await entity<AuditEventPage>(
      await request(harness.app, '/api/audit-events?limit=200', {
        cookie: fixture.administrator.cookie,
      }),
      200,
    );
    const projectScoped = all.items.filter((event) => event.projectId !== null);
    expect(new Set(projectScoped.map((event) => event.projectId))).toEqual(
      new Set([fixture.project.id, other.id]),
    );
    // ログインのイベントはどのProjectにも属さないので、全体の一覧にしか出せない。
    const projectless = all.items.filter((event) => event.projectId === null);
    expect(projectless.length).toBeGreaterThan(0);
    expect(projectless.every((event) => event.action.startsWith('auth.'))).toBe(true);
    const filtered = await entity<AuditEventPage>(
      await request(harness.app, `/api/audit-events?projectId=${other.id}`, {
        cookie: fixture.administrator.cookie,
      }),
      200,
    );
    expect(filtered.items.map(({ projectId, action }) => ({ projectId, action }))).toEqual([
      { projectId: other.id, action: 'project.member.set' },
      { projectId: other.id, action: 'project.create' },
    ]);
    // 画面では、誰がどのProjectで操作したかをUUIDでなく名前で出す。
    expect(filtered.items[0]).toMatchObject({
      actorUserId: fixture.outsider.userId,
      actorName: expect.any(String),
      projectName: 'Other Project',
    });
    const outsiderName = await harness.database.query(
      'SELECT display_name FROM users WHERE id=$1',
      [fixture.outsider.userId],
    );
    expect(filtered.items[0]!.actorName).toBe(outsiderName.rows[0].display_name);
    expect(projectless.every((event) => event.projectName === null)).toBe(true);
  });

  it('hideSignIns=trueではログイン・ログアウト・IdPの同期を除き、ほかの操作は残す', async () => {
    // projectFixtureは4人のユーザーをログインさせ、メンバーを2人設定した。
    const listed = async (query: string) =>
      (
        await entity<AuditEventPage>(
          await request(harness.app, `/api/audit-events?limit=200${query}`, {
            cookie: fixture.administrator.cookie,
          }),
          200,
        )
      ).items.map((event) => event.action);
    expect(await listed('')).toContain('auth.login');
    const withoutSignIns = await listed('&hideSignIns=true');
    expect(withoutSignIns).not.toContain('auth.login');
    expect(withoutSignIns).toContain('project.member.set');
    expect(await listed('&hideSignIns=false')).toContain('auth.login');
    const projectActions = (
      await entity<AuditEventPage>(
        await request(harness.app, `${fixture.basePath}/audit-events?hideSignIns=true`, {
          cookie: fixture.administrator.cookie,
        }),
        200,
      )
    ).items.map((event) => event.action);
    expect(projectActions).toContain('project.member.set');
    expect(
      (
        await request(harness.app, '/api/audit-events?hideSignIns=yes', {
          cookie: fixture.administrator.cookie,
        })
      ).status,
    ).toBe(422);
  });

  it('新しい順にlimitずつ返し、cursorで重複なく続きを読める', async () => {
    for (const role of ['editor', 'viewer', 'editor'] as const) {
      await entity(
        await request(harness.app, `${fixture.basePath}/members/${fixture.viewer.userId}`, {
          method: 'PUT',
          cookie: fixture.administrator.cookie,
          body: { role },
        }),
        200,
      );
    }
    const path = `${fixture.basePath}/audit-events?action=project.member.set&limit=2`;
    const seen: AuditEvent[] = [];
    let cursor: string | null = null;
    do {
      const page: AuditEventPage = await entity<AuditEventPage>(
        await request(harness.app, cursor ? `${path}&cursor=${cursor}` : path, {
          cookie: fixture.administrator.cookie,
        }),
        200,
      );
      expect(page.items.length).toBeLessThanOrEqual(2);
      seen.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    // fixtureがメンバーを2人設定し、このテストがroleを3回変える。
    expect(seen).toHaveLength(5);
    expect(new Set(seen.map((event) => event.id)).size).toBe(5);
    expect(seen[0]!.details).toMatchObject({ previousRole: 'viewer', role: 'editor' });
    const times = seen.map((event) => Date.parse(event.occurredAt));
    expect(times).toEqual([...times].sort((left, right) => right - left));

    expect(
      (
        await request(harness.app, `${fixture.basePath}/audit-events?limit=201`, {
          cookie: fixture.administrator.cookie,
        })
      ).status,
    ).toBe(422);
    const other = await createOtherProject();
    await entity(
      await request(harness.app, `/api/projects/${other.id}/members/${fixture.viewer.userId}`, {
        method: 'PUT',
        cookie: fixture.outsider.cookie,
        body: { role: 'viewer' },
      }),
      200,
    );
    const [foreignEvent] = await storedEvents('project.member.set');
    expect(foreignEvent!.projectId).toBe(other.id);
    expect(
      (
        await request(harness.app, `${fixture.basePath}/audit-events?cursor=${foreignEvent!.id}`, {
          cookie: fixture.administrator.cookie,
        })
      ).status,
    ).toBe(404);
  });

  async function listedPage(path: string): Promise<AuditEventPage> {
    return entity<AuditEventPage>(
      await request(harness.app, path, { cookie: fixture.administrator.cookie }),
      200,
    );
  }

  it('actorで、操作者の名前・メールアドレスの一部に当たるものだけに絞る（大文字と小文字を区別しない）', async () => {
    await createOtherProject();
    const byOutsider = await listedPage('/api/audit-events?limit=200&actor=OUTSIDER');
    expect(byOutsider.items.map((event) => event.action)).toContain('project.create');
    expect(byOutsider.items.every((event) => event.actorUserId === fixture.outsider.userId)).toBe(
      true,
    );
    // `%`と`_`は文字どおりに探す。名前に`%`を含むユーザーはいない。
    expect((await listedPage('/api/audit-events?limit=200&actor=%25')).items).toEqual([]);
    expect((await listedPage('/api/audit-events?limit=200&actor=_')).items).toEqual([]);
    const inProject = await listedPage(`${fixture.basePath}/audit-events?limit=200&actor=outsider`);
    expect(inProject.items).toEqual([]);
  });

  it('occurredFromは含み、occurredToは含まない期間で絞り、形の違う時刻は422にする', async () => {
    const all = (await listedPage('/api/audit-events?limit=200')).items;
    expect(all.length).toBeGreaterThan(2);
    const boundary = all[Math.floor(all.length / 2)]!.occurredAt;
    const query = (name: string, value: string) => `${name}=${encodeURIComponent(value)}`;
    const from = (
      await listedPage(`/api/audit-events?limit=200&${query('occurredFrom', boundary)}`)
    ).items;
    const before = (
      await listedPage(`/api/audit-events?limit=200&${query('occurredTo', boundary)}`)
    ).items;
    expect(from.length).toBeGreaterThan(0);
    expect(from.every((event) => event.occurredAt >= boundary)).toBe(true);
    expect(before.every((event) => event.occurredAt < boundary)).toBe(true);
    expect(from.length + before.length).toBe(all.length);
    const later = new Date(Date.parse(boundary) + 60_000).toISOString();
    expect(
      (await listedPage(`/api/audit-events?${query('occurredFrom', later)}`)).items,
    ).toEqual([]);
    for (const invalid of ['occurredFrom=2026-01-01', 'occurredTo=yesterday'])
      expect(
        (
          await request(harness.app, `${fixture.basePath}/audit-events?${invalid}`, {
            cookie: fixture.administrator.cookie,
          })
        ).status,
      ).toBe(422);
  });

  it('対象とdetailsのIDに今の名前を付け、Projectの一覧ではほかのProjectの名前を出さない', async () => {
    const { item: token } = await mintToken(fixture.administrator.cookie, {
      name: 'Nightly import',
      projectId: fixture.project.id,
      scopes: ['read'],
    });
    const [tokenEvent] = await storedEvents('token.create');
    expect(tokenEvent).toMatchObject({ resourceId: token.id, resourceName: 'Nightly import' });
    const viewerName = (
      await harness.database.query('SELECT display_name FROM users WHERE id=$1', [
        fixture.viewer.userId,
      ])
    ).rows[0].display_name as string;
    const memberEvent = (await storedEvents('project.member.set')).find(
      (event) => event.resourceId === fixture.viewer.userId,
    );
    expect(memberEvent).toMatchObject({
      resourceName: viewerName,
      detailNames: { [fixture.viewer.userId]: viewerName },
    });

    const other = await createOtherProject();
    const missingId = randomUUID();
    await writeAuditEvent(harness.database, {
      actorType: 'system',
      action: 'test.references',
      outcome: 'success',
      resourceType: 'experiment',
      resourceId: fixture.experiment.id,
      projectId: fixture.project.id,
      details: {
        nested: { experimentId: fixture.experiment.id },
        otherProjectId: other.id,
        missingId,
      },
    });
    const [projectEvent] = (
      await listedPage(`${fixture.basePath}/audit-events?action=test.references`)
    ).items;
    expect(projectEvent).toMatchObject({
      resourceName: 'Test Experiment',
      detailNames: { [fixture.experiment.id]: 'Test Experiment' },
    });
    expect(projectEvent!.detailNames).not.toHaveProperty(other.id);
    expect(projectEvent!.detailNames).not.toHaveProperty(missingId);
    const [globalEvent] = await storedEvents('test.references');
    expect(globalEvent!.detailNames).toMatchObject({ [other.id]: 'Other Project' });
    expect(globalEvent!.detailNames).not.toHaveProperty(missingId);
  });

  it('ランチャーの名前は全体のログでだけ付け、コンピュータの名前はProjectのログにも付ける', async () => {
    const { launcher } = await entity<LauncherCreated>(
      await request(harness.app, '/api/launchers', {
        method: 'POST',
        cookie: fixture.administrator.cookie,
        body: { name: 'launcher-1' },
      }),
    );
    const computer = await entity<ComputeTargetDetails>(
      await request(harness.app, '/api/targets', {
        method: 'POST',
        cookie: fixture.administrator.cookie,
        body: {
          ...siteTargetInput({ name: 'Admin PC', submissionMode: 'manual', runtimeKinds: ['docker'] }),
          site: { workDirectory: '/home/admin/mmt', gpuAssignment: 'lease' },
          jobShell: TEST_JOB_SHELL,
        },
      }),
    );
    await writeAuditEvent(harness.database, {
      actorType: 'system',
      action: 'test.shared_references',
      outcome: 'success',
      resourceType: 'compute_target',
      resourceId: computer.id,
      projectId: fixture.project.id,
      details: { launcherId: launcher.id },
    });
    const [projectEvent] = (
      await listedPage(`${fixture.basePath}/audit-events?action=test.shared_references`)
    ).items;
    expect(projectEvent).toMatchObject({ resourceName: 'Admin PC', detailNames: {} });
    const [globalEvent] = await storedEvents('test.shared_references');
    expect(globalEvent!.detailNames).toEqual({ [launcher.id]: 'launcher-1' });
  });
});
