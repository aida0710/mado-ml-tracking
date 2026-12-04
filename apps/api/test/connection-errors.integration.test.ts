import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Project } from '@mmt/contracts';
import { MAX_JSON_BODY_BYTES } from '../src/http/requestBodyLimits.js';
import { createHarness, entity, request, testDatabaseUrl, type Harness } from './harness.js';
import { projectFixture } from './fixtures.js';

type ProjectFixture = Awaited<ReturnType<typeof projectFixture>>;
const PUBLIC_URL = 'https://tracking.example.test';
// 「mado:not-a-token」。MLflowのクライアントがユーザー名とパスワードで送る形。
const BASIC_AUTHORIZATION = 'Basic bWFkbzpub3QtYS10b2tlbg==';

// SDKを初めてつなぐときにありがちな間違い（監査のA-04、A-07）。エラーは、おかしいことを
// 伝えるだけでなく、何を直せばよいかを示さなければならない。
describe.skipIf(!testDatabaseUrl)('接続先とtokenを間違えたときのエラー文（独立PostgreSQL）', () => {
  let harness: Harness;
  let fixture: ProjectFixture;
  beforeAll(async () => {
    harness = await createHarness({ environment: { MMT_PUBLIC_URL: PUBLIC_URL } });
  });
  beforeEach(async () => {
    await harness.reset();
    fixture = await projectFixture(harness);
  });
  afterAll(async () => {
    await harness?.close();
  });

  async function personalToken(scopes: string[]): Promise<string> {
    const minted = await entity<{ token: string }>(
      await request(harness.app, '/api/tokens', {
        method: 'POST',
        cookie: fixture.editor.cookie,
        body: { name: scopes.join(' '), projectId: fixture.project.id, scopes },
      }),
    );
    return minted.token;
  }
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const createNativeRun = (projectId: string, token: string) =>
    request(harness.app, `/api/projects/${projectId}/runs`, {
      method: 'POST',
      headers: bearer(token),
      body: { experimentId: fixture.experiment.id, name: 'first', kind: 'training' },
    });

  it('readだけのtokenで記録すると、足りないscopeと発行し直す場所・用途を返す', async () => {
    const token = await personalToken(['read']);
    const native = await createNativeRun(fixture.project.id, token);
    expect(native.status).toBe(403);
    const nativeError = (await native.json()) as { error: string; code: string };
    expect(nativeError.code).toBe('scope_required');
    expect(nativeError.error).toContain('runs:write');
    expect(nativeError.error).toContain('"Issue API token for this project" under "My API tokens"');
    expect(nativeError.error).toContain('the purpose "Record from SDK"');
    expect(nativeError).toMatchObject({ scope: 'runs:write', purpose: 'recording' });
  });

  it('別のProjectへ送ると、tokenがどのProject用かを名前で返す', async () => {
    const other = await entity<Project>(
      await request(harness.app, '/api/projects', {
        method: 'POST',
        cookie: fixture.administrator.cookie,
        body: { name: 'Other Project', visibility: 'public' },
      }),
    );
    const token = await personalToken(['read', 'runs:write']);
    const response = await createNativeRun(other.id, token);
    expect(response.status).toBe(403);
    const failure = (await response.json()) as { error: string; code: string };
    expect(failure.code).toBe('project_forbidden');
    expect(failure.error).toContain('project "Test Project"');
    expect(failure).toMatchObject({ tokenProjectName: 'Test Project' });
    expect(failure.error).toContain('MMT_PROJECT_ID');
  });

  it('tokenを送らずに記録すると、サインインを求めるauthentication_requiredを返す', async () => {
    const native = await request(harness.app, `/api/projects/${fixture.project.id}/runs`, {
      method: 'POST',
      body: {},
    });
    expect(native.status).toBe(401);
    expect(((await native.json()) as { code: string }).code).toBe('authentication_required');
  });

  it('ネイティブのAPIにBasic認証を送ると、Bearerを使うよう401のbasic_auth_unsupportedを返す', async () => {
    for (const [method, path] of [
      ['GET', '/api/auth/me'],
      ['GET', `/api/projects/${fixture.project.id}/runs`],
      ['POST', `/api/projects/${fixture.project.id}/runs`],
    ] as const) {
      const response = await request(harness.app, path, {
        method,
        headers: { Authorization: BASIC_AUTHORIZATION },
        ...(method === 'POST' ? { body: {} } : {}),
      });
      expect(response.status, `${method} ${path}`).toBe(401);
      const failure = (await response.json()) as { code: string; error: string };
      expect(failure.code, `${method} ${path}`).toBe('basic_auth_unsupported');
      expect(failure.error).toContain('Bearer');
    }
  });

  it('消したMLflow互換API（/api/mlflowとその下）は、パス・メソッド・認証・本文の大きさによらず410で移り先を返す', async () => {
    const token = await personalToken(['read', 'runs:write']);
    const paths = [
      '/api/mlflow',
      '/api/mlflow/',
      `/api/mlflow/projects/${fixture.project.id}/api/2.0/mlflow/runs/create`,
      `/api/mlflow/projects/${fixture.project.id}/api/2.0/mlflow-artifacts/artifacts/runs/x/artifacts/a.txt`,
      '/api/mlflow/api/2.0/mlflow/experiments/get-by-name?experiment_name=x',
      '/api/mlflow/api/3.0/mlflow/traces',
    ];
    const credentials: Record<string, string>[] = [
      {},
      { Authorization: `Bearer ${token}` },
      { Authorization: BASIC_AUTHORIZATION },
      { Authorization: 'Bearer not-a-token' },
    ];
    for (const path of paths)
      for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])
        for (const headers of credentials) {
          const response = await request(harness.app, path, {
            method,
            headers,
            ...(method === 'GET' ? {} : { body: { run_id: 'x' } }),
          });
          const label = `${method} ${path} ${headers.Authorization ?? 'no auth'}`;
          expect(response.status, label).toBe(410);
          expect(await response.json(), label).toEqual({
            error_code: 'ENDPOINT_NOT_FOUND',
            message: expect.stringContaining('the MLflow-compatible API was removed'),
          });
        }
    const oversized = await request(
      harness.app,
      `/api/mlflow/projects/${fixture.project.id}/api/2.0/mlflow-artifacts/artifacts/a.bin`,
      { method: 'PUT', binary: new Uint8Array(MAX_JSON_BODY_BYTES + 1) },
    );
    expect(oversized.status).toBe(410);
    const head = await request(harness.app, '/api/mlflow/api/2.0/mlflow/experiments/list', {
      method: 'HEAD',
    });
    expect(head.status).toBe(410);
    // /api/mlflowで始まるだけの別の名前は、消したAPIではない。
    const unknownNative = await request(harness.app, '/api/mlflowx');
    expect(await unknownNative.json()).toEqual({ error: 'API route not found', code: 'not_found' });
  });
});
