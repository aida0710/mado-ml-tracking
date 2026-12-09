---
name: mado-mt
description: mado ML Tracking（mt・MMT。実験管理）に、学習・前処理・評価のRun、メトリクス、分布、Artifact、モデル、データセットを記録する・記録を読むときに使う。やりたいことから、使うSDKの関数・API・読むページを選ぶ対応表と、接続先・tokenの置き場所・はまりどころ。「mtに記録して」「MMTに登録して」で使う。mt自体の開発には使わない。
---

# mado ML Tracking（mt）に記録する

mtは機能が多いが、ほかの案件から使うのは「Runを作って値を記録する」「モデル・データセットをバージョンとして登録する」の2つがほとんど。このファイルで使う機能を選び、詳細は該当ページだけを読む。全ページを読まない。

## 用語

| 用語 | 意味 |
|---|---|
| Project | 権限と保存先の単位。tokenはProjectごとに発行する |
| Experiment | Runをまとめる入れ物。名前で指定でき、無ければ作られる。削除のAPIは無い（名前・説明・タグは変えられる）。タグ（`modal: text`など）で見分けられる |
| Run | 1回の実行の記録。kindは`training`・`finetuning`・`inference`・`evaluation`・`processing` |
| Artifact | Runに付くファイル（重み、生成物、ログなど） |
| Model／ModelVersion | モデルとその重みのバージョン。バージョンは不変 |
| Dataset／DatasetVersion | データセットとそのバージョン。URIの参照か、アップロードしたファイル。不変 |
| Job・worker・コンピュータ | mtからコードを実行させる仕組み。記録だけなら使わない |

## 最初に決めること

1. **どのProject・Experimentか。** 指示に無ければユーザーに聞く。Projectを勝手に作らない。
2. **Pythonから記録できるか。** できるならSDK（`mado_tracking`）を使う。Python以外（TypeScriptのWorker、シェル）はAPIを直接呼ぶ（[references/rest-api.md](references/rest-api.md)）。
3. **mtに実行させる必要があるか。** 学習や前処理を自分で動かして結果を記録するだけなら、Job・worker・Task・コードバージョン・自動実行ルールは不要。頼まれたときだけ使う。

## 接続

接続先・Project・tokenの置き場所は環境ごとに違うので、このファイルには書かない。次の順で探す。

1. `~/.claude/mado-mt.local.md`があれば最初に読む（その環境の接続先、tokenのファイル、固有のはまりどころを書いたメモ。リポジトリには入れない）。
2. 環境変数`MMT_API_URL`・`MMT_API_TOKEN`・`MMT_PROJECT_ID`（必要なら`MMT_EXPERIMENT_ID`）が設定済みならそれを使う。
3. どちらも無ければユーザーに聞く。tokenは、ユーザーに画面で発行してもらう（Experimentsの［SDKで記録］→［このProject用のAPI tokenを発行］。用途「SDKから記録する」で`read`・`runs:write`・`registry:write`・`artifacts:write`が付く）。

tokenの値は画面・会話・リポジトリに出さない。自分だけが読めるファイル（600）に置いて読み込む。

```sh
set -a; . <tokenのファイル>; set +a
curl -sS -H "Authorization: Bearer $MMT_API_TOKEN" "$MMT_API_URL/api/auth/token"   # scopeと限定したProjectが出れば使える
```

## SDKを入れる

PyPIには無い。GitHubから入れる（Python 3.11以上）。

```sh
python3 -m venv .venv
.venv/bin/pip install 'mado-tracking[telemetry] @ git+https://github.com/aida0710/mado-ml-tracking.git#subdirectory=python'
```

`[telemetry]`はGPU・CPUの使用率、`[telemetry,media]`はnumpyの配列やPILの画像を音声・画像として記録するときに付ける。

## 最小の例

```python
import mado_tracking

with mado_tracking.start_run(
    experiment_name="whisper-small-finetune",   # 無ければ作られる
    name="lr-1e-4",
    kind="training",
    parameters={"learning_rate": 1e-4},
    system_metrics=True,                        # GPU・CPU・メモリも記録する
) as run:
    for step in range(100):
        run.log_metrics({"train.loss": loss}, step=step)
    run.log_artifact("model.bin")
```

`with`を抜けると完了、例外で抜けると失敗になる。

## やりたいこと → 使うもの → 読むページ

下の表の「ページ」は説明書（https://aida0710.github.io/mado-ml-tracking/）のパス。本文は、このリポジトリの中なら`pages/<パス>.md`、外からは`https://raw.githubusercontent.com/aida0710/mado-ml-tracking/main/pages/<パス>.md`で取得できる。

### 記録する

| やりたいこと | 使うもの | ページ |
|---|---|---|
| Runを作ってparams・metricsを記録する | `start_run()`、`run.log_params()`、`run.log_metrics()`、`run.set_tags()` | tracking/sdk |
| 学習ログの文を残す | `run.log(message, level=)` | tracking/sdk |
| Experimentにタグ（`modal: text`など）を付ける | `start_run(experiment_tags=)`（新しいRunを作るたびに足し込む）、`Client().update_experiment(project_id, experiment_id, tags=)` | tracking/runs |
| GPU・CPU・メモリの使用量を記録する | `start_run(system_metrics=True)` | tracking/sdk |
| ファイル・フォルダをRunに付ける | `run.log_artifact()`、`run.log_artifacts()` | data/artifacts、data/uploads |
| 言語ごとの時間・クラスごとの件数などの内訳 | `run.log_distribution()` | tracking/sdk、tracking/charts |
| 区間ごとの値（長さの分布など） | `count_histogram()`、`run.log_histogram()` | tracking/sdk |
| stepごとの音声・画像・動画・表（聴き比べ） | `run.log_audio()`・`log_image()`・`log_video()`・`log_table()` | tracking/media、data/audio |
| 止めた学習を同じRunに続けて記録する | `start_run(run_id=, resume="must")` | tracking/sdk |
| checkpointを残す・途中から再開する | `run.log_checkpoint()`、`run.resume_checkpoint()` | models/checkpoints |
| mtに届かないマシン（計算機など）で記録して後から送る | `start_run(mode="offline")` → 届くマシンで`mado-tracking sync` | tracking/sdk、reference/cli |
| 既にあるRunに後から値を足す（別のスクリプトから） | `Client().get_run(project_id, run_id)` | tracking/sdk |
| ハイパーパラメータの探索 | `SweepsClient`、`trial_parameters()` | tracking/sweeps |

### 登録する

| やりたいこと | 使うもの | ページ |
|---|---|---|
| 学習Runの重みをモデルのバージョンにする | `run.register_output_model(model_name=, family=, artifact_id=)`（S3などに置いた重みは`weights_uri=`） | models/registry |
| Runと関係なくモデルを登録する | `Client().register_model()` | models/registry |
| S3・ファイルシステムにあるデータを、参照のバージョンとして登録する | `Client().register_dataset(name=, version=, uri=, digest=)` | data/datasets |
| 手元のフォルダをアップロードしてバージョンにする | `Client().register_dataset(name=, files=)` | data/datasets |
| Runの出力をデータセットのバージョンにする（前処理の結果） | `run.register_output_dataset(version=, uri=, digest=)` | data/datasets |
| Runの入力のデータセット・モデルを結び付ける（来歴） | `start_run(input_dataset_version_ids=, model_version_id=)` | data/datasets、models/registry |
| バージョンのファイル数・合計サイズ・時間長、内訳の分布 | data/datasetsの「ファイル数・大きさ・長さを記録する」「バージョンの分布」 | data/datasets |
| 登録済みのバージョンに親（生成元）を足す | data/datasetsの「登録済みの版に生成元を追加する」 | data/datasets |
| `production`などのAliasを付ける・昇格の条件 | 画面かAPI | models/registry、models/promotion |

### 読む

| やりたいこと | 使うもの | ページ |
|---|---|---|
| 条件でRunを探す | `Client().search_runs(project_id, filter="metrics.loss < 0.1", order_by=...)` | tracking/runs |
| Runを比べる・図にする・レポートにまとめる | 画面（Compare、図、Reports） | tracking/compare、tracking/charts、data/reports |
| Artifactを取得する | `Client().download_artifact_to()` | data/artifacts |
| 全APIの入力・出力・必要なscope | `GET $MMT_API_URL/api/openapi.json`（`read`のtoken） | reference/api |

### 頼まれたときだけ使う

| やりたいこと | ページ |
|---|---|
| mtからJobとして実行させる（worker、SSH・コンテナ） | compute/worker、compute/targets、compute/jobs、models/tasks |
| モデル登録後に推論・評価を自動で回す | models/automation、models/promotion |
| 前処理のワークフロー、hook、site（launcher） | compute/workflows、compute/hooks、compute/sites |
| token・Service Account・権限・SSO・保存先 | admin/tokens、admin/permissions、admin/sso、data/storage |
| mado S3 Data Catalogとの接続 | admin/plugins |

## はまりどころ

- **MLflowからは記録できない。** `/api/mlflow/...`は410。`MLFLOW_TRACKING_URI`を使う古いスクリプトはSDKかAPIに書き換える（対応表はreference/apiの「MLflow互換のAPIは無い」）。
- **Experimentを削除するAPIは無い**（v0.12.0。名前と説明の変更だけ）。試しに作らない。名前を決めてから作る。
- **参照のデータセットのバージョンはdigestが必須**（`sha256:`と64桁の小文字の16進数。`sha256:`は省略可）。中身が増え続ける保存先は、参照先を表す文字列のSHA-256を入れた前例がある。
- **バージョンは不変。** 登録後にURI・digestは変えられない。直すなら新しいバージョンを作る。
- **`register_output_model()`は`training`・`finetuning`のRunだけ。** ほかのkindではエラーになる。
- **metricsはNaN・無限大を受け付けない。** 分布の値は有限で0以上。同じkeyとstepに違う内容を送ると409。
- **オフライン記録では、モデル・データセットの登録、checkpoint、Runの再開が使えない。** 送る側のtokenには`runs:write`と`artifacts:write`が要る。
- **403 `scope_required`**はtokenのscope不足（応答の`scope`に足りないscope）。**403 `project_forbidden`**は別のProjectのtoken。**401 `identity_sync_required`**はSSOのユーザーが7日以上ブラウザでログインしていない（ユーザーに一度ログインしてもらう）。

## 資料

- 説明書のページの本文: 上の`pages/<パス>.md`。画面の操作は説明書のサイトのほうが画像付きで分かりやすい。
- SDKの引数: 入れた仮想環境の`site-packages/mado_tracking/`（`client.py`、`run.py`）。使用例は`<仮想環境>/share/mado-tracking/examples/`。
