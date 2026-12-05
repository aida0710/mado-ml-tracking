import { describe, expect, it } from 'vitest';
import { scopeRequiredError } from '../src/domain/tokenAccessErrors.js';

describe('scopeRequiredError', () => {
  it('workerのtokenにartifacts:writeが足りないと、記録用ではなくworker用の発行を勧める', () => {
    const error = scopeRequiredError('artifacts:write', ['read', 'worker:execute']);
    expect(error.details).toMatchObject({ scope: 'artifacts:write', purpose: 'worker' });
    expect(error.message).toContain('"Run jobs as a worker" (scopes: read, worker:execute, artifacts:write)');
  });

  it('workerの用途は人のtokenに無いので、project adminにService Accountの行から発行してもらうよう伝える', () => {
    const error = scopeRequiredError('artifacts:write', ['read', 'worker:execute']);
    expect(error.message).toContain(
      'ask a project admin to issue a new token with the purpose "Run jobs as a worker"',
    );
    expect(error.message).toContain('from "Issue API token" of a service account under "Service accounts" in Project settings');
  });

  it('今のscopeを含む用途が無ければ、足りないscopeを含む最初の用途を勧める', () => {
    const error = scopeRequiredError('artifacts:write', ['jobs:write']);
    expect(error.details).toMatchObject({ purpose: 'recording' });
  });

  it('自分のtokenで足りる用途は、プロジェクト設定の「My API tokens」の発行のボタンを名指しする', () => {
    const error = scopeRequiredError('runs:write', ['read']);
    expect(error.message).toBe(
      'the API token lacks the scope runs:write required for this operation; issue a new token with the purpose "Record from SDK" (scopes: read, runs:write, registry:write, artifacts:write) from "Issue API token for this project" under "My API tokens" in Project settings',
    );
  });

  it('全体のscopeは、Projectを選ばずに全体管理者が発行するよう伝える', () => {
    const error = scopeRequiredError('audit:read', ['read']);
    expect(error.details).toMatchObject({ purpose: null });
    expect(error.message).toContain('global administrator');
  });
});
