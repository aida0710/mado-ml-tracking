// 保存したコードバージョンのファイルと実行の設定を読むだけの表示（Codeの画面、Runの実行スナップショット、
// Taskからジョブを起動）。
export const codeSourceText = {
  codesEmpty: 'No code yet.',
  codesEmptyCanRegister: 'No code yet. Use Register code to add the code that training and inference run.',
  // 入力欄の名前（引数のJSON配列など）とは別に、読むだけの表示で使う短い名前。
  commandLine: 'Command',
  testCommandLine: 'Test command',
  requirementsList: 'Dependencies',
  sourceHeading: 'Files',
  editedFiles: 'Files changed on top of the repository',
  noEditedFiles: 'Uses the repository files as they are (no changed files).',
  deletedFiles: 'Deleted files',
  noFiles: 'No files.',
} as const;
