import type { AuditEvent } from '@mmt/contracts';
import { AuditEventDetails } from './AuditEventDetails';
import { AuditResourceLabel } from './AuditResourceLabel';
import { ResponsiveTable } from './ResponsiveTable';
import { auditActionLabel, auditActorLabel, auditProjectLabel } from '../lib/auditEventDisplay';
import { formatDate } from '../lib/format';
import { useLocale } from '../i18n/useLocale';
import { accessText } from '../i18n/access';

const outcomeLabels: Record<AuditEvent['outcome'], string> = {
  get success() { return accessText.auditOutcomeSuccess; },
  get denied() { return accessText.auditOutcomeDenied; },
  get failure() { return accessText.auditOutcomeFailure; },
};

/**
 * 監査ログの記録を新しい順に並べる。全体のログ（`isGlobal`）ではProjectの列を足し、全体管理の
 * 画面にある対象もリンクにする。詳細は長くなるので、行を開いたときに項目ごとに出す。
 */
export function AuditEventsTable({
  events,
  empty,
  isGlobal,
}: {
  events: AuditEvent[];
  empty: string;
  isGlobal: boolean;
}) {
  useLocale();
  return (
    <ResponsiveTable
      rows={events}
      rowKey={(event) => event.id}
      empty={empty}
      columns={[
        {
          key: 'occurredAt',
          priority: 'primary',
          header: accessText.auditOccurredAt,
          className: 'audit-label',
          render: (event) => formatDate(event.occurredAt),
        },
        ...(isGlobal
          ? [
              {
                key: 'project',
                priority: 'secondary' as const,
                header: accessText.auditProject,
                className: 'audit-label',
                render: (event: AuditEvent) => auditProjectLabel(event),
              },
            ]
          : []),
        {
          key: 'actor',
          // 操作者はメールアドレスのように折り返せない名前が多く、スマートフォンで行に残すと操作の列が
          // 1語ずつに折れて読めない。閉じた行は「いつ・何を」にし、誰かは開いた行と絞り込みで見る。
          priority: 'secondary',
          header: accessText.auditActor,
          className: 'audit-label',
          render: (event) => (
            <span title={event.actorUserId ?? undefined}>{auditActorLabel(event)}</span>
          ),
        },
        {
          key: 'action',
          priority: 'primary',
          header: accessText.auditAction,
          className: 'audit-label',
          // 拒否と失敗は操作の横に印を付ける。スマートフォンでは結果の列が開いた行の中へ移るので、
          // こうすれば閉じた行にも出る。
          render: (event) => (
            <span title={event.action}>
              {auditActionLabel(event.action)}
              {event.outcome !== 'success' && (
                <span className="audit-outcome-tag">{outcomeLabels[event.outcome]}</span>
              )}
            </span>
          ),
        },
        {
          key: 'outcome',
          priority: 'secondary',
          header: accessText.auditOutcome,
          className: 'audit-label',
          render: (event) => outcomeLabels[event.outcome],
        },
        {
          key: 'resource',
          priority: 'secondary',
          header: accessText.auditResource,
          render: (event) => <AuditResourceLabel event={event} linksAdminScreens={isGlobal} />,
        },
        {
          key: 'details',
          priority: 'detail',
          header: accessText.auditDetails,
          render: (event) => <AuditEventDetails event={event} />,
        },
      ]}
    />
  );
}
