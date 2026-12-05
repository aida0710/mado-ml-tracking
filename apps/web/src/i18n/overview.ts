import * as english from './en/overview';
import { localized } from './localized';

// Projectの概要の画面。動いているRun、最近の失敗、最近のモデルバージョンとレポートを並べる。
export const overviewText = localized({
  overview: '概要',
  overviewRunningRuns: '実行中のRun',
  overviewRunningRunsEmpty: '実行中のRunはありません',
  overviewRunningRunsOpen: '実行中のRunをすべて見る',
  overviewFailedRunsEmpty: 'この間に失敗したRunはありません',
  overviewFailedRunsOpen: '失敗したRunをすべて見る',
  overviewModelVersions: '最近登録されたモデルバージョン',
  overviewModelVersionsEmpty: 'モデルバージョンはまだ登録されていません',
  overviewModelVersionsOpen: 'Modelsを開く',
  overviewReports: '最近更新されたレポート',
  overviewReportsOpen: 'Reportsを開く',
  overviewRun: 'Run',
  overviewExperiment: '実験',
  overviewStartedAt: '開始日時',
  overviewEndedAt: '終了日時',
  overviewError: 'エラー',
  overviewModelVersion: 'モデル / バージョン',
  overviewRegisteredAt: '登録日時',
  overviewNoExperiments: 'まだ実験がありません。Experimentsで最初の実験を作ると、Runを記録できます。',
  overviewNoExperimentsForViewer: 'まだ実験がありません。',
  overviewOpenExperiments: 'Experimentsを開く',
}, english.overviewText);

// 値を埋め込む文言。catalogのtextTemplatesにまとめる。
export const overviewTextTemplates = localized({
  overviewDescription: (count: number) => `それぞれ新しい順に${count}件まで出します。`,
  overviewFailedRuns: (hours: number) => `直近${hours}時間に失敗したRun`,
}, english.overviewTextTemplates);
