---
title: API
description: mado ML TrackingのAPIの認証、共通の形、エラー、機能ごとの分類と、OpenAPI（openapi.json）の取得方法。MLflowの記録の呼び出しに当たるAPI。
---

# API

mado ML TrackingのAPIは`/api`の下にあります。Python SDK（`mado-tracking`）、worker、画面は、どれもこのAPIを使います。Pythonから使う場合は、APIを直接呼ぶより[Python SDK](/tracking/sdk)が便利です。

## 認証

| 方法 | 使う場面 |
| --- | --- |
| `Authorization: Bearer <API token>` | SDK、スクリプト、CI、worker |
| session cookie | ブラウザ（画面）。変更の操作ではOriginを検証します |

Basic認証は受け付けません。`Authorization: Basic ...`で送ると、401 `basic_auth_unsupported`になります。

API tokenの発行とscopeは[API tokenとService Account](/admin/tokens)を参照してください。tokenでの操作は、scopeとtokenの所有者のProjectのRoleを両方確かめます。

```sh
export MMT_API_URL=https://tracking.example.com
printf 'API token: '; read -r -s MMT_API_TOKEN; echo
export MMT_API_TOKEN

curl -sS -H "Authorization: Bearer $MMT_API_TOKEN" "$MMT_API_URL/api/projects"
```

一部の操作はブラウザのsessionでだけ使えます。API tokenで呼ぶと403 `session_required`になります。

- 自分のパスワードの変更
- コンピュータの自分の設定（保存と削除）
- 全体管理者でない人による、コンピュータ（site）の追加と設定の変更
- アーカイブしたProjectの完全な削除

API tokenの発行と失効、Service Account、全体の監査ログ、ユーザーの管理は、`tokens:manage`・`audit:read`・`users:manage`を付けたtokenで使えます（[API tokenとService Account](/admin/tokens)）。

## 共通の形

- JSONのキーはcamelCaseです。
- IDはUUID、日時はISO 8601（UTC）です。
- 1件の取得・作成は、そのものを直接返します。一覧は`{items: [...]}`の形です。続きがある一覧は`nextCursor`を返すので、次の要求の`cursor`に渡します。
- JSONの本文は既定で4MiBまでです。例外（オフライン記録の後送りは32MiB、DatasetVersionの作成は128MiB）はOpenAPIに書いています。
- Artifactの本体の取得はHTTPのRangeに対応しています。

## エラー

エラーは次の形で返します。`error`は人が読むための英語の文、`code`はプログラムで判定するための値です。判定には`code`を使ってください。文に入る値（足りないscope、parameter名、上限など）は、`error`と`code`の横の項目にも入ります。画面は`error`の文をそのまま出します。

```json
{"error": "the API token lacks the scope runs:write required for this operation; issue a new token with the purpose \"Record from SDK\" (scopes: read, runs:write, registry:write, artifacts:write) from \"Issue API token for this project\" under \"My API tokens\" in Project settings", "code": "scope_required", "scope": "runs:write", "purpose": "recording"}
```

| status | よくある`code` | 意味 |
| --- | --- | --- |
| 400 | `invalid_cursor`、`invalid_request` | 検索条件やcursorが正しくない |
| 401 | `authentication_required`、`invalid_token` | ログインしていない、tokenが無効・失効・期限切れ |
| 401 | `basic_auth_unsupported` | Basic認証で送った。`Authorization: Bearer <API token>`にする |
| 401 | `identity_sync_required` | SSOのユーザーが7日以上ブラウザでログインしていない（[Authentik（SSO）](/admin/sso)） |
| 403 | `scope_required` | tokenのscopeが足りない（`scope`に足りないscope、`purpose`に発行し直すときの用途が入る） |
| 403 | `project_forbidden` | ProjectのRoleが足りない、またはtokenを限定したProjectと違う（後者は`tokenProjectName`にtokenのProject名が入る） |
| 403 | `session_required` | ブラウザのsessionでだけ使える操作 |
| 403 | `job_token_forbidden` | Job限定tokenで許されていない操作 |
| 403 | `job_owner_required` | ほかの人が作成したJobの停止・再実行（作成者かProjectのAdminだけ） |
| 403 | `password_change_required` | 初回ログインのパスワード変更が済んでいない |
| 404 | `not_found` | 対象が無い、または別のProjectのもの |
| 409 | `conflict`ほか | 状態の競合（最後のAdminを外す、終わったJobへの操作、Jobが動いているProjectのアーカイブ（`project_has_active_jobs`）、アーカイブしていないProjectの削除（`project_not_archived`）、使われているデータセットのバージョンの削除（`dataset_version_in_use`）など） |
| 410 | （`error_code`が`ENDPOINT_NOT_FOUND`） | `/api/mlflow/...`への要求（[MLflow互換のAPIは無い](#mlflow-api)） |
| 413 | `artifact_too_large` | Artifactが上限（既定200GiB）を超えた |
| 422 | `invalid_request`ほか | 入力の形式や値が正しくない |
| 429 | `rate_limited` | ログインの試行回数の上限。`Retry-After`秒待つ |
| 503 | `oidc_unavailable` | AuthentikにつながらずSSOのsessionを確かめられない |
| 503 | `database_unavailable` | DBにつながらない（`GET /healthz`） |

## MLflow互換のAPIは無い {#mlflow-api}

MLflowのREST API（`/api/mlflow/...`）はありません。`MLFLOW_TRACKING_URI`にmado ML TrackingのURLを設定したMLflowのSDKやツールには、どの要求にも410が返ります。tokenの有無は問いません。

```json
{"error_code": "ENDPOINT_NOT_FOUND", "message": "the MLflow-compatible API was removed from mado ML Tracking; record with the mado_tracking SDK or the API under /api/projects/<project>/"}
```

本文は、MLflowのクライアントが例外の文に出せる形（`error_code`と`message`）です。ほかのエラーの形（`error`と`code`）とは違います。

記録は、[Python SDK](/tracking/sdk)か、`/api/projects/<Project ID>/`の下のAPIで行います。MLflowの記録の呼び出しに当たるものは次のとおりです。

| MLflow | Python SDK | API |
| --- | --- | --- |
| `start_run` | `start_run()` | `POST /api/projects/<Project ID>/runs` |
| `log_param`、`log_params` | `run.log_params()` | `PATCH /api/projects/<Project ID>/runs/<Run ID>`の`parameters`（渡したキーを足し、同じキーは置き換えます） |
| `set_tag`、`set_tags` | `run.set_tags()` | 同じ`PATCH`の`tags` |
| `log_metric`、`log_metrics`、`log_batch` | `run.log_metrics()` | `POST /api/projects/<Project ID>/runs/<Run ID>/metrics` |
| `log_artifact` | `run.log_artifact()` | `PUT /api/projects/<Project ID>/runs/<Run ID>/artifacts`。大きなファイルは[再開できるアップロード](/data/uploads) |
| `end_run` | `with`を抜ける、`run.finish()` | 同じ`PATCH`の`status` |
| `register_model` | `run.register_output_model()` | `POST /api/projects/<Project ID>/models/<Model ID>/versions` |

## 機能ごとの分類

OpenAPIでは、APIを次の分類（tag）に分けています。

| 分類 | 内容 |
| --- | --- |
| `system` | 稼働確認（`GET /healthz`。`/api`の外）とOpenAPI |
| `auth` | ログイン、session、自分のアカウント |
| `access` | Projectのメンバー、groupへの付与 |
| `tokens` | API token、Service Account |
| `projects` | Project、Experiment |
| `runs` | Runの記録・検索・比較・再開 |
| `analysis` | メトリクスの系列、探索結果の分析 |
| `media` | Runのstepごとの音声・画像・動画・表 |
| `collaboration` | Runの説明文、コメント |
| `saved-views`、`reports` | 保存ビュー、共有レポート |
| `sync` | オフライン記録の後送り |
| `checkpoints` | 学習の途中再開 |
| `sweeps` | ハイパーパラメータの探索 |
| `registry` | Model、Code、Datasetとそのバージョン |
| `automation` | モデル登録後の自動実行と連鎖 |
| `evaluation`、`promotion` | 評価結果の比較、昇格ポリシーと判定 |
| `tasks` | Taskと起動 |
| `artifacts`、`artifact-uploads` | Artifactの保存・一覧・取得、再開可能なupload |
| `execution` | Job、Compute target、worker |
| `worker` | workerだけが使うAPI（`worker:execute`のtoken） |
| `notifications`、`operations` | 通知、運用アラート |
| `audit` | 監査ログ |
| `admin` | 全体管理（プロジェクト、保存先とディレクトリ候補、ユーザー、Plugins） |

## OpenAPI（openapi.json）

すべてのrouteの認可、入力、出力、エラーコードを、OpenAPI 3.1の形式で公開しています。

- 動いているサーバーから: ログインしたブラウザか、`read` scopeのtokenで`GET /api/openapi.json`を取得します。
- リポジトリから: [docs/openapi.json](https://github.com/aida0710/mado-ml-tracking/blob/main/docs/openapi.json)

```sh
curl -sS -H "Authorization: Bearer $MMT_API_TOKEN" "$MMT_API_URL/api/openapi.json" -o openapi.json
```

取得したファイルは、Swagger UIやRedoc、OpenAPIのクライアント生成ツールで読み込めます。

OpenAPIには、このアプリ独自の項目があります。

| 項目 | 内容 |
| --- | --- |
| `security` | `sessionCookie`か`bearerToken`。`bearerToken`の値は必要なscope |
| `x-mmt-access` | 必要なProjectのRoleとscope、ブラウザのsessionだけで使えるか |
| `x-mmt-job-token` | Job限定tokenで呼べるか（`read`、`write`、`forbidden`。`write`はtokenのRunへの書き込みだけ） |
| `x-mmt-error-codes` | statusごとのエラーコード |
| `x-mmt-max-body-bytes` | 本文の上限が既定と違うrouteの上限 |

振る舞いの正本はリポジトリの`docs/api-contract.md`で、`openapi.json`はそれを機械で読める形にしたものです。両者の食い違いはテストで検出しています。
