import { shellQuote } from './shellSnippet';

/**
 * 引数の配列（コードバージョンの実行コマンド）を、ターミナルに打つ1行の形で書く。空白や記号を含む
 * 引数はシングルクォートで囲むので、画面からコピーしてもそのまま動く。
 */
export function formatCommandLine(argv: readonly string[]): string {
  return argv.map(shellQuote).join(' ');
}
