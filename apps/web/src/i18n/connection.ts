import * as english from './en/connection';
import { localized } from './localized';
// Python SDK（mado-tracking）から記録する手順の案内。プロジェクト設定とExperimentsの画面に出す。
export const connectionText = localized({
  recordingConnection: 'SDKから接続',
  recordingGuideToggle: 'SDKで記録',
  projectId: 'プロジェクトID',
  experimentId: '実験ID',
  recordingSdkInstall: 'インストール（Python 3.11以上）',
  recordingEnvironment: '環境変数（tokenは実行時に入力）',
  recordingPython: 'Pythonの例',
  recordingExamples: '設定例（インストール・環境変数・Python）',
  recordingTokenIssuedIn: 'API tokenの発行:',
  recordingSdkExperimentByName:
    'start_runにexperiment_name="実験名"を渡すと、IDの代わりに名前で実験を選べます。その名前の実験が無ければ作ります。',
  recordingSdkNamedExperiment:
    'experiment_nameの実験が無ければ作ります。Experimentsで実験を選んで［SDKで記録］を開くと、その実験のIDを入れた例になります。',
  recordingServiceAccountHint:
    '長期の自動処理やworkerには、Service Accountのtokenを使ってください。SSOユーザーのtokenは、グループの確認から7日を過ぎると止まります。',
} as const, english.connectionText);
