/** 利用者が入れた文字を、LIKE・ILIKEでそのままの文字として探せるようにする（`%`・`_`・`\`を打ち消す）。 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}
