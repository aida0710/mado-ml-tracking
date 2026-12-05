import type { AuditEvent, JsonValue } from '@mmt/contracts';
import { auditDetailKeyLabels, auditLogText } from '../i18n/auditLog';
import { formatDate, formatValue } from './format';

// APIが記録する時刻（Date.toISOString()の形）。画面のほかの日時と同じ形で出す。
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** 詳細の1項目。`ids`は、名前に置き換えたID（読む人が元のIDも確かめられるようにする）。 */
export interface AuditDetailEntry {
  key: string;
  label: string;
  value: string;
  ids: string[];
}

type AuditDetailsEvent = Pick<AuditEvent, 'details' | 'detailNames'>;

function formatDetailValue(
  value: JsonValue,
  detailNames: AuditEvent['detailNames'],
  ids: string[],
): string {
  if (typeof value === 'string' && detailNames[value] !== undefined) {
    ids.push(value);
    return detailNames[value];
  }
  if (typeof value === 'boolean') return value ? auditLogText.auditDetailYes : auditLogText.auditDetailNo;
  if (typeof value === 'string' && ISO_TIMESTAMP_PATTERN.test(value)) return formatDate(value);
  if (Array.isArray(value))
    return value.map((item) => formatDetailValue(item, detailNames, ids)).join(', ');
  return formatValue(value);
}

/**
 * 監査イベントのdetailsを、項目名と読める値の並びにする。IDはAPIが引いた今の名前に、時刻は
 * 画面の日時の形に置き換え、名前の無い項目名とIDは元のまま出す。
 */
export function auditDetailEntries(event: AuditDetailsEvent): AuditDetailEntry[] {
  return Object.entries(event.details).map(([key, value]) => {
    const ids: string[] = [];
    return {
      key,
      label: auditDetailKeyLabels[key] ?? key,
      value: formatDetailValue(value, event.detailNames, ids),
      ids,
    };
  });
}
