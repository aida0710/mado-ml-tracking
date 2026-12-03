import * as english from './en/datasetShares';
import { localized } from './localized';
// 設定の画面の、Projectの間のデータセットの共有。
export const datasetSharesText = localized({
  datasetShares: 'データセットの共有',
  datasetSharesDescription:
    '共有した先のProjectでは、このProjectのデータセットのバージョンをファイルの名前で探し、来歴の親にできます。取得と前処理のように、別々のProjectで動く処理の来歴をつなぐのに使います。',
  datasetSharedWith: '共有した先',
  datasetSharedFrom: 'このProjectへ共有している元',
  datasetSharesEmpty: '共有はありません',
  datasetShareAdd: '共有先を追加',
  datasetShareProject: '共有先のProject',
  datasetShareNoCandidates: '共有できるProjectがありません。',
  datasetShareCreatedAt: '共有した日時',
  datasetShareRemove: '共有をやめる',
  datasetShareRemoveConfirm:
    '共有をやめます。共有先が既に親にしたバージョンの記録は残り、来歴にも出続けます。',
  datasetShareAdminOnly: '共有の追加と取り消しは、このProjectのAdminだけができます。',
} as const, english.datasetSharesText);
