import { useState } from 'react';
import type { AuditEvent } from '@mmt/contracts';
import { auditApi, type AuditEventFilter } from '../api/audit';
import { useQuery } from './useQuery';
import { useSettledValue } from './useSettledValue';

/** どのイベントを読むか。1つのProjectのログか、全体管理者が見る全体のログ。 */
export type AuditEventScope = { projectId: string } | 'global';

export interface AuditEventsState {
  /** 今のページのイベント（新しい順）。 */
  items: AuditEvent[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  filter: AuditEventFilter;
  /** 条件を変えると、1ページ目に戻る。 */
  setFilter: (filter: AuditEventFilter) => void;
  pageNumber: number;
  pageSize: number;
  hasNextPage: boolean;
  showFirstPage: () => void;
  showPreviousPage: () => void;
  showNextPage: () => void;
}

// ログインはセッションのたびに記録され、探したい変更を埋もれさせるので、最初は隠しておく。
// 1回のクリックで出せる。
const INITIAL_AUDIT_FILTER: AuditEventFilter = { hideSignIns: true };
// プロジェクト設定の中の1節。ほかの節を押し流さないよう、数件ずつ出す。
const PROJECT_AUDIT_PAGE_SIZE = 10;
// 監査ログだけの画面。APIの既定の1ページと同じ件数。
const GLOBAL_AUDIT_PAGE_SIZE = 50;
// 操作者は打つたびに問い合わせず、入力が止まってから探す（ユーザーの検索と同じ間）。
const ACTOR_SEARCH_SETTLE_MS = 300;

/**
 * 監査ログを1ページずつ読む。cursorでしか進めないので、読んだページのcursorを覚えて前のページへ
 * 戻る。ログを見ている利用者に読む権限が無いときはnullを渡し、要求を送らないようにする。
 */
export function useAuditEvents(scope: AuditEventScope | null): AuditEventsState {
  const [filter, setFilterState] = useState<AuditEventFilter>(INITIAL_AUDIT_FILTER);
  const [cursorHistory, setCursorHistory] = useState<string[]>([]);
  const { settled: settledActor } = useSettledValue(filter.actor?.trim() ?? '', ACTOR_SEARCH_SETTLE_MS);
  const projectId = scope !== null && scope !== 'global' ? scope.projectId : null;
  const pageSize = projectId === null ? GLOBAL_AUDIT_PAGE_SIZE : PROJECT_AUDIT_PAGE_SIZE;
  const requestedFilter: AuditEventFilter = { ...filter, actor: settledActor || undefined };
  const cursor = cursorHistory.at(-1);
  // 文字列のキーにして、同じProjectの新しいscopeオブジェクトでは取得し直さない。
  const scopeKey = scope === null ? null : projectId ?? 'global';
  const page = useQuery({
    key:
      scopeKey === null
        ? null
        : `${scopeKey}:audit-events:${JSON.stringify(requestedFilter)}:${cursor ?? ''}`,
    load: (signal) => {
      const request = { limit: pageSize, cursor, filter: requestedFilter, signal };
      return projectId === null
        ? auditApi.globalEvents(request)
        : auditApi.projectEvents(projectId, request);
    },
  });
  const nextCursor = page.value?.nextCursor ?? null;
  return {
    items: page.value?.items ?? [],
    loading: page.loading,
    error: page.error,
    reload: page.reload,
    filter,
    setFilter: (next) => {
      setFilterState(next);
      setCursorHistory([]);
    },
    pageNumber: cursorHistory.length + 1,
    pageSize,
    hasNextPage: nextCursor !== null,
    showFirstPage: () => setCursorHistory([]),
    showPreviousPage: () => setCursorHistory((history) => history.slice(0, -1)),
    showNextPage: () => {
      if (nextCursor) setCursorHistory((history) => [...history, nextCursor]);
    },
  };
}
