// ILIKEの`%`・`_`と、そのエスケープの`\`を文字どおりに探すよう、利用者の入力をエスケープする。

/** 入力をどこかに含む値に当たるILIKEのパターン。 */
export function containsLikePattern(query: string): string {
  return `%${query.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
