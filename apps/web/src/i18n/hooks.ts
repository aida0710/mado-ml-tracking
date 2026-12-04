import * as english from './en/hooks';
import { localized } from './localized';
import {
  HOOK_WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS,
  MAX_JOB_CHAIN_DEPTH,
  type HookCheckpointMode,
  type HookConcurrency,
  type HookExecutionStatus,
  type HookExecutionSubject,
  type HookSkipReason,
  type HookTrigger,
  type HookWebhookSignature,
} from '@mmt/contracts';

const SECONDS_PER_MINUTE = 60;

// Hooksの画面。一覧、作成のダイアログ、フックの設定、手動の起動、実行。
export const hooksText = localized({
  hooks: 'Hooks',
  hookList: 'フック',
  hookExecutions: '実行履歴',
  newHook: 'フックを作成',
  noHooks: 'フックはまだありません。［フックを作成］で、Runの終了やモデルの登録などをきっかけにJobを起動できます。',
  noHookExecutions: '実行履歴はまだありません',
  hookTrigger: 'きっかけ',
  hookOwner: '所有者',
  hookOwnerHint: 'フックはこの所有者の権限でJobを起動し、作るRunの作成者になります。',
  hookTransferNoAccounts:
    'ほかに移管できるService Accountがありません。移管先はプロジェクト設定でrole editorかadminの有効なService Accountとして作成します。',
  hookFilter: 'きっかけの絞り込み',
  hookFilterHint:
    '空の項目では絞り込みません。条件に合わないイベントでは起動せず、実行履歴も残しません。',
  hookFilterModelFamilies: 'モデル系列',
  hookFilterExperiments: '実験',
  hookFilterRunKinds: 'Runの実行種別',
  hookFilterRunStatuses: 'Runの終了状態',
  hookFilterTags: 'Runのタグ（JSON・すべて一致）',
  hookNoFilter: '絞り込みなし',
  hookTemplate: '起動するJob',
  hookModelVersion: 'モデルバージョン',
  hookInheritModelVersion: 'きっかけのRunのモデルバージョンを使う',
  hookRegisteredModelVersion: '登録されたモデルバージョンで起動します。',
  hookInheritOutputDatasets: 'きっかけのRunの出力データセットバージョンも入力にする',
  hookArraySize: 'arrayの個数（任意。空なら1つのJob）',
  hookDatasetPartition: 'arrayで分ける入力データセットバージョン（任意・ファイルを持つバージョン）',
  hookCheckpointMode: 'checkpointごとの起動',
  hookCheckpointEvery: '何個ごとに起動するか',
  hookConcurrency: '前のJobが終わる前のイベント',
  hookMaxStartsPerHour: '1時間あたりの起動回数の上限',
  hookLimits: '起動の制限',
  hookResources: 'Jobごとの資源',
  hookWebhookSignature: '署名の形式',
  hookFixedSettings:
    '作成後は有効・無効だけを変更できます。設定を変えるときは［複製して新しく作る］で今の設定を写したフックを作り、古いフックは無効にしてください。',
  hookCopy: '複製して新しく作る',
  hookCopyTitle: 'フックを複製して作成',
  hookCopyHint:
    '元のフックの設定を写しています。変えたいところだけ直して作成してください。元のフックはそのまま残るので、不要なら無効にしてください。',
  hookCopyWebhookHint: 'webhookのフックは、複製すると新しい受け口と秘密鍵になります。送信元の設定も変えてください。',
  hookWebhookUrl: '受け口のURL',
  hookEnabled: '有効',
  hookDisabled: '無効',
  hookStart: '手動で起動',
  hookStartPayload: '本文（JSON・任意）',
  hookStartPayloadHint:
    'Jobの中では/mmt/context/trigger-payload.json（環境変数MMT_TRIGGER_PAYLOAD_FILE）として読めます。',
  hookStartConfirm: '起動する',
  hookWebhookCreated: 'Webhookの設定',
  hookWebhookSecret: '署名の秘密鍵',
  hookWebhookSecretOnce:
    '秘密鍵はこの画面で一度だけ表示します。閉じると二度と表示できません。送信元に設定してから閉じてください。',
  hookWebhookPathHint:
    'このURLを送信元（GitHubのWebhookなど）に登録します。この画面と別の名前でAPIを公開しているときは、そのホストにpathを付けます。署名が合わない要求と、無効にしたフックへの要求は受け付けません。',
  hookManualSiteNotice:
    'この実行先は手動投入のsiteです。フックが作ったJobは、所有者がsiteのログインノードでmado-tracking submitを実行するまで待機します。',
  hookExecutionSubject: '対象',
  hookExecutionOutcome: '結果',
  hookExecutionLinks: '関連',
  hookExecutionWaitingRun: '待っているRun',
  hookExecutionRequestedBy: '起動した人',
  hookAllHooks: 'すべてのフック',
  hookShowExecutions: '実行履歴を見る',
  hookViewFilter: '表示するフック',
  hookFilters: 'フックの絞り込み',
  hookNameError: 'フックの名前を入力してください。',
  hookTriggerError: 'きっかけを選択してください。',
  hookTargetError: '選択したコードバージョンのRuntimeに対応する有効な実行先を選択してください。',
  hookCodeError: '実行種別とモデル系列に対応するコードバージョンを選択してください。',
  hookReferenceError: 'このプロジェクトの実験、モデルバージョン、データセットバージョンを選択してください。',
  hookPartitionError:
    'arrayで分ける入力データセットバージョンは、arrayの個数を指定したうえで、ファイルを持つバージョンから選択してください。',
  hookSignatureError: '署名の形式を選択してください。',
} as const, english.hooksText);

export const hookTriggerLabels: Record<HookTrigger, string> = localized({
  manual: '手動・起動API',
  model_registered: 'モデルバージョンの登録',
  run_finished: 'Runの終了',
  array_finished: 'arrayの終了',
  checkpoint_saved: 'checkpointの保存',
  webhook: '外部webhook',
}, english.hookTriggerLabels);

export const hookCheckpointModeLabels: Record<HookCheckpointMode, string> = localized({
  every: '毎回',
  every_k: 'k個ごと',
  latest: '最新だけ（評価中に増えた分は最新の1つにまとめる）',
  skip_if_running: '実行中なら飛ばす',
}, english.hookCheckpointModeLabels);

export const hookConcurrencyLabels: Record<HookConcurrency, string> = localized({
  queue: 'すべて起動する',
  skip_if_running: '前のJobが実行中ならイベントをスキップする',
}, english.hookConcurrencyLabels);

export const hookWebhookSignatureLabels: Record<HookWebhookSignature, string> = localized({
  github: 'GitHub（X-Hub-Signature-256）',
  mmt: 'MMT（X-MMT-Signature）',
}, english.hookWebhookSignatureLabels);

// 送信側が配信ごとにどう署名するか。作成した直後に、署名の秘密鍵の隣に出す。
export const hookWebhookSignatureHints: Record<HookWebhookSignature, string> = localized({
  github:
    'GitHubのWebhookでは、Content typeをapplication/jsonにし、この秘密鍵をSecretに設定します。X-GitHub-Deliveryが同じ再送は1回として扱います。',
  mmt: `送信元は、X-MMT-Signature: t=<unix秒>,v1=<HMAC-SHA256(秘密鍵, "<t>.<本文>")の16進>と、重複判定に使うX-MMT-Deliveryを付けて送ります。時刻のずれは${HOOK_WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS / SECONDS_PER_MINUTE}分まで受け付けます。`,
}, english.hookWebhookSignatureHints);

export const hookExecutionStatusLabels: Record<HookExecutionStatus, string> = localized({
  pending: 'Runの終了待ち',
  // モデルの自動実行履歴（automationOutcomeLabels）と同じ言い方にする。
  queued: '起動済み',
  skipped: '起動せず',
  failed: '起動に失敗',
}, english.hookExecutionStatusLabels);

export const hookSkipReasonLabels: Record<HookSkipReason, string> = localized({
  loop_detected: '同じ連鎖でこのフックが起動済み',
  chain_too_deep: `連鎖の深さが上限（${MAX_JOB_CHAIN_DEPTH}段）を超える`,
  rate_limited: '1時間あたりの起動回数の上限',
  already_running: '前のJobが終わっていない',
  owner_access_revoked: '所有者がプロジェクトの権限を失っている',
  superseded: '新しいcheckpointに置き換え',
  source_run_unsuccessful: 'きっかけのRunが失敗・停止',
  source_run_timeout: 'Runの終了待ちの期限切れ',
  hook_disabled: 'フックが無効',
}, english.hookSkipReasonLabels);

export const hookExecutionSubjectLabels: Record<HookExecutionSubject, string> = localized({
  manual: '手動',
  model_version: 'モデルバージョン',
  run: 'Run',
  array_group: 'array',
  checkpoint: 'checkpoint',
  webhook: 'webhook',
}, english.hookExecutionSubjectLabels);

// 値を埋め込む文言。
export const hooksTextTemplates = localized({
  hookSkipped: (reason: string) => `起動せず（${reason}）`,
  hookTransferConfirm: (hookName: string, accountName: string) =>
    `「${hookName}」の所有者を ${accountName} に移します。以後のフックの起動はこのService Accountの権限で行います。`,
  hookEnableConfirm: (name: string) =>
    `「${name}」を有効にします。以後のイベントで、所有者の権限でJobを起動します。`,
  hookDisableConfirm: (name: string) =>
    `「${name}」を無効にします。以後のイベントでは起動しません。待っている実行も起動しなくなります。`,
  hookStartConfirm: (name: string) =>
    `「${name}」を起動し、所有者の権限でJobを登録します。`,
  hookCheckpointEveryError: (max: number) =>
    `何個ごとに起動するかは1〜${max}の整数で指定してください。`,
  hookMaxStartsError: (max: number) =>
    `1時間あたりの起動回数の上限は1〜${max}の整数で指定してください。`,
  hookPayloadTooLarge: (maxKiB: number) => `本文は${maxKiB}KiB以内にしてください。`,
  hookCheckpointEveryK: (every: number) => `${every}個ごと`,
  hookCopyName: (name: string) => `${name}（複製）`,
  hookStarted: (outcome: string) =>
    `起動を受け付けました（結果: ${outcome}）。その後の状態は実行履歴で確認できます。`,
}, english.hooksTextTemplates);
