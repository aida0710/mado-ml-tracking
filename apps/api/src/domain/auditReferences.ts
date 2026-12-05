import type { AuditEvent, JsonValue } from '@mmt/contracts';
import { isUuidText } from './uuidText.js';

/** 名前を付ける前の行。対象とdetailsのIDの名前は、ページの全部の行についてまとめて引く。 */
export type StoredAuditEvent = Omit<AuditEvent, 'resourceName' | 'detailNames'>;

// detailsの入れ子をたどる深さ。記録側のdetailsは2段まで（{config: {targetId}}など）なので、余裕を見て4段。
const MAX_DETAILS_DEPTH = 4;

/** detailsの値（入れ子の配列・オブジェクトの中も含む）にあるUUIDの形の文字列。 */
function detailIds(value: JsonValue, depth = 0): string[] {
  if (isUuidText(value)) return [value];
  if (depth >= MAX_DETAILS_DEPTH || value === null || typeof value !== 'object') return [];
  const children = Array.isArray(value) ? value : Object.values(value);
  return children.flatMap((child) => detailIds(child, depth + 1));
}

/**
 * ページの監査イベントが指すID（対象のIDと、detailsの値のID）。名前をまとめて1回で引くために使う。
 * 操作者とProjectの名前は一覧のクエリで結合済みなので、ここには含めない。
 */
export function collectAuditReferenceIds(events: readonly StoredAuditEvent[]): string[] {
  const ids = new Set<string>();
  for (const event of events) {
    if (isUuidText(event.resourceId)) ids.add(event.resourceId.toLowerCase());
    for (const id of detailIds(event.details)) ids.add(id.toLowerCase());
  }
  return [...ids];
}

/**
 * 引いた名前を、イベントの対象（resourceName）とdetailsのID（detailNames）に付ける。detailNamesの
 * キーはdetailsに書かれたままのID。
 */
export function withAuditReferenceNames(
  event: StoredAuditEvent,
  names: ReadonlyMap<string, string>,
): AuditEvent {
  const detailNames: Record<string, string> = {};
  for (const id of detailIds(event.details)) {
    const name = names.get(id.toLowerCase());
    if (name !== undefined) detailNames[id] = name;
  }
  return {
    ...event,
    resourceName: isUuidText(event.resourceId)
      ? (names.get(event.resourceId.toLowerCase()) ?? null)
      : null,
    detailNames,
  };
}
