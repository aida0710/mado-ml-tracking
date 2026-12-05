import {
  GLOBAL_TOKEN_SCOPES,
  TOKEN_PURPOSE_LABELS,
  TOKEN_PURPOSE_SCOPES,
  TOKEN_PURPOSES,
  type TokenPurpose,
  type TokenScope,
} from '@mmt/contracts';
import { DomainError } from './errors.js';

/*
 * API token でできないことを頼まれたときの失敗。画面の設定を写した人が直せるように、足りない scope と
 * それを持つ token の発行のしかた、または token がどの Project のものかを伝える。画面は code と横の項目
 * （`scope`・`purpose`・`tokenProjectName`）から組み立てられる。
 */

/**
 * 足りない scope を持つ token の、発行の画面の用途。今の token の scope もすべて含む用途を先に選ぶ
 * （worker の token に artifacts:write が足りないなら、記録用ではなく worker 用を勧める）。無ければ
 * その scope を含む用途のうち一覧で最初に出るもの。admin を含む用途は無い。
 */
function purposeIncludingScope(scope: string, heldScopes: readonly string[]): TokenPurpose | null {
  const candidates = TOKEN_PURPOSES.filter((candidate) =>
    TOKEN_PURPOSE_SCOPES[candidate].some((included) => included === scope),
  );
  const coversHeldScopes = (candidate: TokenPurpose) =>
    heldScopes.every((held) => TOKEN_PURPOSE_SCOPES[candidate].some((included) => included === held));
  return candidates.find(coversHeldScopes) ?? candidates[0] ?? null;
}

/*
 * 発行の入口は、英語の画面の名前で指す。自分の token は Project settings の「My API tokens」の
 * ボタン、worker の用途は人の token には無く、project admin が「Service accounts」の行のボタンで
 * Service Account に発行する。
 */
const PERSONAL_TOKEN_ENTRY = '"Issue API token for this project" under "My API tokens" in Project settings';
const SERVICE_ACCOUNT_TOKEN_ENTRY = '"Issue API token" of a service account under "Service accounts" in Project settings';

function howToIssueScope(scope: string, purpose: TokenPurpose | null): string {
  if (GLOBAL_TOKEN_SCOPES.includes(scope as TokenScope))
    return `a global administrator must issue a token with ${scope} without choosing a project`;
  if (!purpose) return `ask a project admin to issue a token with ${scope}`;
  // 用途の名前は画面の言語で違うので、どの言語でも同じ scope の名前を添える。
  const tokenToIssue = `a new token with the purpose "${TOKEN_PURPOSE_LABELS[purpose]}" (scopes: ${TOKEN_PURPOSE_SCOPES[purpose].join(', ')})`;
  return purpose === 'worker'
    ? `ask a project admin to issue ${tokenToIssue} from ${SERVICE_ACCOUNT_TOKEN_ENTRY}`
    : `issue ${tokenToIssue} from ${PERSONAL_TOKEN_ENTRY}`;
}

export function scopeRequiredError(scope: string, heldScopes: readonly string[]): DomainError {
  const purpose = purposeIncludingScope(scope, heldScopes);
  return new DomainError({
    status: 403,
    code: 'scope_required',
    message: `the API token lacks the scope ${scope} required for this operation; ${howToIssueScope(scope, purpose)}`,
    details: { scope, purpose },
  });
}

export function tokenProjectMismatchError(tokenProjectName: string | null): DomainError {
  const owner = tokenProjectName ? `project "${tokenProjectName}"` : 'another project';
  return new DomainError({
    status: 403,
    code: 'project_forbidden',
    message: `the API token belongs to ${owner}; check the project ID of the destination (MMT_PROJECT_ID) or use a token issued in that project`,
    details: { tokenProjectName },
  });
}
