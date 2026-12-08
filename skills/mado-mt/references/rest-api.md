# SDKを使わずにAPIで記録する

Pythonが使えない環境（TypeScriptのWorker、シェルのスクリプト）から記録するときの最小の形。Pythonが使えるならSDKを使う。v0.12.0のOpenAPIで確かめた内容。全項目は`GET $MMT_API_URL/api/openapi.json`にある。

## 共通

- パスは`$MMT_API_URL/api/projects/$MMT_PROJECT_ID/...`。ヘッダーは`Authorization: Bearer $MMT_API_TOKEN`と`Content-Type: application/json`。
- JSONのキーはcamelCase、IDはUUID、日時はISO 8601（`2026-01-02T03:04:05Z`）。
- 一覧は`{"items": [...]}`。続きがあれば`nextCursor`を次の要求の`cursor`に渡す。
- エラーは`{"error": "...", "code": "..."}`。判定には`code`を使う。
- 定義に無いキーを送ると422（`additionalProperties: false`）。

## 記録の流れ

| 順 | 要求 | 本文 | scope | 成功 |
|---|---|---|---|---|
| 1 | `GET /experiments` | — | `read` | 200。名前からExperimentのIDを探す |
| 1' | `POST /experiments` | `{"name": "..."}`（`description`は任意） | `runs:write` | 201。無いときだけ作る。削除のAPIは無い |
| 2 | `POST /runs` | `{"experimentId", "name", "kind"}`が必須。任意で`parameters`・`tags`・`inputDatasetVersionIds`・`modelVersionId`・`parentRunId` | `runs:write` | 201。応答の`id`がRun ID |
| 3 | `PATCH /runs/<Run ID>` | `{"parameters": {...}}`・`{"tags": {...}}`（渡したキーを足し、同じキーは置き換える） | `runs:write` | 200 |
| 4 | `POST /runs/<Run ID>/metrics` | `{"metrics": [{"name", "value", "step", "timestamp"}]}`。4項目とも必須、1回1,000点まで | `runs:write` | 204 |
| 5 | `POST /runs/<Run ID>/distributions` | `{"items": [...]}`。1回100件まで（下） | `runs:write` | 201 |
| 6 | `POST /runs/<Run ID>/logs` | `{"entries": [{"timestamp", "level", "message"}]}`。`level`は`info`・`warning`・`error` | `runs:write` | 204 |
| 7 | `PUT /runs/<Run ID>/artifacts?path=<Run内のパス>` | ファイルの本体（`Content-Type`はそのまま保存される） | `artifacts:write` | 201。大きなファイルは説明書のdata/uploads |
| 8 | `PATCH /runs/<Run ID>` | `{"status": "finished"}`（`failed`・`canceled`も） | `runs:write` | 200。Runを終える |

`kind`は`training`・`finetuning`・`inference`・`evaluation`・`processing`。`status`を送らないRunは実行中のまま残るので、最後に必ず8を送る。

```sh
api="$MMT_API_URL/api/projects/$MMT_PROJECT_ID"
auth=(-H "Authorization: Bearer $MMT_API_TOKEN" -H 'Content-Type: application/json')

run_id=$(curl -sS "${auth[@]}" -X POST "$api/runs" \
  -d "{\"experimentId\": \"$MMT_EXPERIMENT_ID\", \"name\": \"preprocess-001\", \"kind\": \"processing\"}" | jq -r .id)

curl -sS "${auth[@]}" -X POST "$api/runs/$run_id/metrics" \
  -d "{\"metrics\": [{\"name\": \"kept_hours\", \"value\": 12.5, \"step\": 0, \"timestamp\": \"$(date -u +%FT%TZ)\"}]}"

curl -sS "${auth[@]}" -X PATCH "$api/runs/$run_id" -d '{"status": "finished"}'
```

## 分布

内訳（`categorical`）と区間（`histogram`）の2種類。`key`・`kind`・`step`は必須、`unit`・`timestamp`は任意。

```json
{"items": [
  {"key": "kept_hours_by_language", "kind": "categorical", "step": 0, "unit": "hours",
   "valueType": "amount", "categories": [{"label": "ja", "value": 120.5}, {"label": "en", "value": 80.2}]},
  {"key": "segment_seconds", "kind": "histogram", "step": 0, "unit": "seconds",
   "edges": [1, 2, 5, 10, 20, 30], "values": [10, 42, 77, 30, 5]}
]}
```

`valueType`は量なら`amount`、誤り率のような評価値なら`score`。`edges`は`values`より1つ多い。値は有限で0以上。同じ`key`と`step`に違う内容を送ると409。

## 登録

| 要求 | 本文 | scope |
|---|---|---|
| `POST /datasets` | `{"name"}`（`description`・`namespace`は任意） | `registry:write` |
| `POST /datasets/<Dataset ID>/versions` | 参照のバージョンは`version`・`uri`・`digest`。任意で`sourceRunId`・`parentDatasetVersionIds`・`fileCount`・`totalSize`・`durationSeconds`・`metadata`・`schema` | `registry:write` |
| `POST /models` | `{"name", "family"}` | `registry:write` |
| `POST /models/<Model ID>/versions` | `weightsUri`か`artifactId`。任意で`version`（省くと自動採番）・`sourceRunId`・`parentModelVersionIds`・`metadata` | `registry:write` |

`digest`は`sha256:`と64桁の小文字の16進数（`sha256:`は省略可）。`sourceRunId`と親のバージョンを入れると、画面のLineageでRun・データセット・モデルのつながりをたどれる。

## 探す

`POST /runs/search`（`read`）。本文は`filter`・`orderBy`・`experimentIds`・`kinds`・`statuses`・`limit`・`cursor`で、どれも任意。`filter`と`orderBy`はMLflowの検索構文（`metrics.loss < 0.1 AND params.lr = '0.01'`、`metrics.loss ASC`）。
