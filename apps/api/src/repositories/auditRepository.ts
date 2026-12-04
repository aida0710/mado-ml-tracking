import type { AuditActorType, AuditOutcome, JsonObject } from '@mmt/contracts';
import { first, rows, type Connection } from '../db/database.js';
import type { StoredAuditEvent } from '../domain/auditReferences.js';
import { containsLikePattern } from './likePatterns.js';

export interface AuditEventInput {
  actorType: AuditActorType;
  actorUserId?: string | null;
  actorTokenId?: string | null;
  action: string;
  outcome: AuditOutcome;
  resourceType: string;
  resourceId?: string | null;
  projectId?: string | null;
  details?: JsonObject;
  ipAddress?: string | null;
  userAgent?: string | null;
}

// 呼び出し側は業務のトランザクションの接続を渡し、監査の行をそれと一緒にコミットまたは
// ロールバックさせる。
export async function writeAuditEvent(
  connection: Connection,
  event: AuditEventInput,
): Promise<void> {
  await connection.query(
    `INSERT INTO audit_events(actor_type,actor_user_id,actor_token_id,action,outcome,resource_type,
    resource_id,project_id,details,ip_address,user_agent) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11)`,
    [
      event.actorType,
      event.actorUserId ?? null,
      event.actorTokenId ?? null,
      event.action,
      event.outcome,
      event.resourceType,
      event.resourceId ?? null,
      event.projectId ?? null,
      JSON.stringify(event.details ?? {}),
      event.ipAddress ?? null,
      event.userAgent ?? null,
    ],
  );
}

export interface AuditEventFilter {
  projectId?: string;
  action?: string;
  actorUserId?: string;
  /** 操作者の表示名・メールアドレス・ユーザー名の一部（大文字と小文字を区別しない）。 */
  actor?: string;
  /** この時刻以降（含む）に起きたもの。 */
  occurredFrom?: string;
  /** この時刻より前（含まない）に起きたもの。 */
  occurredTo?: string;
  outcome?: AuditOutcome;
  /** ページから除く操作（閲覧者がサインインを隠しているときはサインイン）。 */
  excludedActions?: readonly string[];
  // 前のページの最後のイベントのID。ページはそのイベントを含めず、その次から続く。
  cursor?: string;
  limit: number;
}

// 名前は読むときに結合する。名前を変えた利用者やProjectは、古いイベントでも今の名前で表示する。
const auditEventColumns = `a.id,a.occurred_at,a.actor_type,a.actor_user_id,u.display_name AS actor_name,
  a.actor_token_id,a.action,a.outcome,a.resource_type,a.resource_id,a.project_id,
  p.name AS project_name,a.details,a.ip_address,a.user_agent`;

// (occurred_at,id)によるキーセットのページ分けは、新しいイベントが追加されてもずれない。
export async function listAuditEvents(
  connection: Connection,
  filter: AuditEventFilter,
): Promise<StoredAuditEvent[]> {
  return rows<StoredAuditEvent>(
    connection,
    `SELECT ${auditEventColumns} FROM audit_events a
    LEFT JOIN users u ON u.id=a.actor_user_id LEFT JOIN projects p ON p.id=a.project_id
    WHERE ($1::uuid IS NULL OR a.project_id=$1) AND ($2::text IS NULL OR a.action=$2)
      AND ($3::uuid IS NULL OR a.actor_user_id=$3) AND ($4::text IS NULL OR a.outcome=$4)
      AND ($5::uuid IS NULL OR (a.occurred_at,a.id) < (SELECT occurred_at,id FROM audit_events WHERE id=$5))
      AND NOT (a.action = ANY($7::text[]))
      AND ($8::text IS NULL OR u.display_name ILIKE $8 OR u.email ILIKE $8 OR u.username ILIKE $8)
      AND ($9::timestamptz IS NULL OR a.occurred_at >= $9)
      AND ($10::timestamptz IS NULL OR a.occurred_at < $10)
    ORDER BY a.occurred_at DESC,a.id DESC LIMIT $6`,
    [
      filter.projectId ?? null,
      filter.action ?? null,
      filter.actorUserId ?? null,
      filter.outcome ?? null,
      filter.cursor ?? null,
      filter.limit,
      filter.excludedActions ?? [],
      filter.actor ? containsLikePattern(filter.actor) : null,
      filter.occurredFrom ?? null,
      filter.occurredTo ?? null,
    ],
  );
}

/**
 * 監査ログに出てくるIDの、今の名前。対象（resource_id）とdetailsの値のIDを、種類を問わずまとめて
 * 引く。IDはどれもランダムなUUIDなので、表をまたいで重ならない。消えたもの・名前の無いもの
 * （コメントなど）は返さない。Projectの監査ログ（`projectId`）では、そのProjectのものと、Projectに
 * 属さないもの（ユーザー、公開のコンピュータ）だけを引き、ほかのProjectの名前を読ませない。
 * ランチャーと非公開のコンピュータの名前は、Projectの管理者には見えないものなので、全体のログで
 * だけ引く。
 */
export async function findAuditReferenceNames(
  connection: Connection,
  ids: readonly string[],
  scope: { projectId?: string },
): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const named = await rows<{ id: string; name: string }>(
    connection,
    `SELECT id::text AS id,name FROM (
      SELECT id,display_name AS name,NULL::uuid AS project_id,kind='launcher' AS is_admin_only FROM users
      UNION ALL SELECT id,name,id,false FROM projects
      UNION ALL SELECT id,name,project_id,false FROM api_tokens
      UNION ALL SELECT id,name,NULL,visibility='private' FROM compute_targets
      UNION ALL SELECT id,name,NULL,true FROM launchers
      UNION ALL SELECT id,name,project_id,false FROM experiments
      UNION ALL SELECT id,name,project_id,false FROM runs
      UNION ALL SELECT id,name,project_id,false FROM sweeps
      UNION ALL SELECT id,title,project_id,false FROM reports
      UNION ALL SELECT id,name,project_id,false FROM saved_views
      UNION ALL SELECT id,name,project_id,false FROM models
      UNION ALL SELECT v.id,m.name||' v'||v.version,v.project_id,false FROM model_versions v
        JOIN models m ON m.id=v.model_id
      UNION ALL SELECT id,name,project_id,false FROM datasets
      UNION ALL SELECT v.id,d.name||' v'||v.version,v.project_id,false FROM dataset_versions v
        JOIN datasets d ON d.id=v.dataset_id
      UNION ALL SELECT id,name,project_id,false FROM codes
      UNION ALL SELECT id,name,project_id,false FROM experiment_tasks
      UNION ALL SELECT id,name,project_id,false FROM workflows
      UNION ALL SELECT id,name,project_id,false FROM hooks
      UNION ALL SELECT id,name,project_id,false FROM notification_channels
      UNION ALL SELECT id,name,project_id,false FROM model_automation_rules
      UNION ALL SELECT id,name,project_id,false FROM model_promotion_policies
    ) named
    WHERE id=ANY($1::uuid[])
      AND ($2::uuid IS NULL OR project_id=$2 OR (project_id IS NULL AND NOT is_admin_only))`,
    [ids, scope.projectId ?? null],
  );
  return new Map(named.map((entry) => [entry.id, entry.name]));
}

// Projectの一覧はそのProjectのイベントだけをcursorとして受け付け、ほかのProjectのIDを探られない
// ようにする。
export async function auditCursorExists(
  connection: Connection,
  cursor: { id: string; projectId?: string },
): Promise<boolean> {
  return Boolean(
    await first(
      connection,
      'SELECT id FROM audit_events WHERE id=$1 AND ($2::uuid IS NULL OR project_id=$2)',
      [cursor.id, cursor.projectId ?? null],
    ),
  );
}
