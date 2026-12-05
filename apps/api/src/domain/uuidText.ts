// 8-4-4-4-12の16進の文字列。RFC 4122のvariantは問わない（fixtureや取り込んだ行のIDも通す）。
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 値がUUIDの形の文字列か。 */
export function isUuidText(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}
