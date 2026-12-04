import { requestJson } from '@mado/design-system/http';
import type { AuditEvent } from '@mmt/contracts';
import { auditEventPageSchema } from '@mmt/contracts/schemas';
import { auditPeriodBounds } from '../lib/auditPeriod';
import { projectPath } from './http';

/** ログの絞り込み条件。APIが絞り込むので、ページ送りも絞り込んだログの中で進む。 */
export interface AuditEventFilter {
  outcome?: AuditEvent['outcome'];
  /** ログイン・ログアウトと、IdPとの同期を除く。 */
  hideSignIns?: boolean;
  /** 操作名（`token.create`など）。 */
  action?: string;
  /** 操作者の名前・メールアドレス・ユーザー名の一部。 */
  actor?: string;
  /** 全体のログだけ。Projectのログは、そのProjectのものしか無い。 */
  projectId?: string;
  /** 期間の始めの日（`YYYY-MM-DD`、ブラウザの時間帯）。その日を含む。 */
  fromDate?: string;
  /** 期間の終わりの日（`YYYY-MM-DD`、ブラウザの時間帯）。その日を含む。 */
  toDate?: string;
}

export interface AuditPageRequest {
  limit: number;
  cursor?: string;
  filter?: AuditEventFilter;
  signal?: AbortSignal;
}

function auditPageQuery({ limit, cursor, filter = {} }: AuditPageRequest): URLSearchParams {
  const query = new URLSearchParams({ limit: String(limit) });
  const { occurredFrom, occurredTo } = auditPeriodBounds(filter);
  const conditions: Record<string, string | undefined> = {
    projectId: filter.projectId,
    action: filter.action,
    actor: filter.actor?.trim() || undefined,
    outcome: filter.outcome,
    occurredFrom,
    occurredTo,
    hideSignIns: filter.hideSignIns ? 'true' : undefined,
    cursor,
  };
  for (const [name, value] of Object.entries(conditions)) if (value) query.set(name, value);
  return query;
}

function fetchAuditPage(path: string, page: AuditPageRequest) {
  return requestJson(`${path}?${auditPageQuery(page)}`, {
    schema: auditEventPageSchema,
    init: { signal: page.signal },
  });
}

export const auditApi = {
  // ProjectのAPIはprojectIdの条件を受け付けない（パスのProjectだけを読む）。
  projectEvents: (projectId: string, page: AuditPageRequest) =>
    fetchAuditPage(`${projectPath(projectId)}/audit-events`, {
      ...page,
      filter: { ...page.filter, projectId: undefined },
    }),
  // 全体管理者だけ。どのProjectにも属さない記録（ログイン、ユーザー、保存先）も含む。
  globalEvents: (page: AuditPageRequest) => fetchAuditPage('/api/audit-events', page),
};
