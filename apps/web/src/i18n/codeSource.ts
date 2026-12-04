import * as english from './en/codeSource';
import { localized } from './localized';
// Codeの画面の、保存したコードバージョンのファイルと実行の設定を読むだけの表示。
export const codeSourceText = localized({
  codesEmpty: 'コードはまだありません。',
  codesEmptyCanRegister: 'コードはまだありません。［コードを登録］から、学習や推論で動かすコードを登録します。',
  // 入力欄の名前（引数のJSON配列など）とは別に、読むだけの表示で使う短い名前。
  commandLine: '実行コマンド',
  testCommandLine: 'テストコマンド',
  requirementsList: '依存パッケージ',
  sourceHeading: 'ファイル',
  editedFiles: 'リポジトリの上で変更したファイル',
  noEditedFiles: 'リポジトリのファイルをそのまま使います（変更したファイルはありません）。',
  deletedFiles: '削除したファイル',
  noFiles: 'ファイルがありません。',
} as const, english.codeSourceText);
