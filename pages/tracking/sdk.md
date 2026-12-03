---
title: Python SDKで記録する
description: mado-trackingのインストール、start_run、log_metrics、分布、システムメトリクス、Runの再開、オフライン記録とsync。
---

# Python SDKで記録する

![SDKで記録した学習RunのMetricsタブ](/images/tracking-run-metrics.png)

`mado-tracking`は、学習コードからRunを記録するPython SDKです。params・metrics・Artifactの記録に加え、GPUやメモリの使用量（システムメトリクス）、終わったRunへの追記、APIに届かないマシンでのオフライン記録に対応しています。

公式のMLflow 3 SDKから記録することもできます（[MLflow 3から記録する](/tracking/mlflow)）。既存のMLflowのコードをそのまま使うならMLflow、システムメトリクスやオフライン記録、stepごとの音声を使うならこのSDKが向いています。

## こんなときに向いています

- 学習のたびに、lossとGPU使用率を同じ画面で確かめたい
- 途中で止めた学習を、同じRunに続きのstepから記録したい
- 前処理で残った時間を、言語ごとの内訳として記録したい
- 社内ネットワークに直接つながらないコンピュータで学習し、結果を後から送りたい

## インストールする {#install}

Python 3.11以上が必要です。学習を実行するマシンのターミナルで、仮想環境を作ってインストールします。

Linux・macOS:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install \
  'mado-tracking[telemetry] @ git+https://github.com/aida0710/mado-ml-tracking.git#subdirectory=python'
```

Windows（PowerShell）:

```powershell
py -3 -m venv .venv
.venv\Scripts\python -m pip install `
  "mado-tracking[telemetry] @ git+https://github.com/aida0710/mado-ml-tracking.git#subdirectory=python"
```

`[telemetry]`はシステムメトリクス用の`psutil`と`nvidia-ml-py`を入れます。numpyの配列やPILの画像を音声・画像として記録する場合は`[telemetry,media]`にします。

インストールできたかは、次のコマンドで確かめます。`usage: mado-tracking`から始まるヘルプが出れば完了です。

```bash
.venv/bin/mado-tracking --help
```

## 接続先とtokenを設定する

SDKは環境変数から接続先とAPI tokenを読みます。［Experiments］で実験を選び、見出しの右の［SDKで記録］を押すと、このProjectと実験のIDを入れた下の環境変数の例が開き、［コピー］で写せます（［プロジェクト設定］の同じ「SDK・MLflow 3から接続」には、実験のIDを除いた例があります）。tokenはそこにある［このProject用のAPI tokenを発行］から作れます。記録には`read`と`runs:write`、Artifactを送るなら`artifacts:write`のscopeが必要です。このボタンはこれらを選んだ状態で発行画面を開きます（[API token](/admin/tokens)）。

| 環境変数 | 入力する値 | 例 |
| --- | --- | --- |
| `MMT_API_URL` | WebのURL（`/api`まででもよい） | `https://tracking.example.internal` |
| `MMT_API_TOKEN` | API token | 画面で発行した値 |
| `MMT_PROJECT_ID` | 記録先ProjectのID | ［SDKで記録］の`プロジェクトID` |
| `MMT_EXPERIMENT_ID` | 記録先ExperimentのID | 実験の見出しの下と［SDKで記録］の`実験ID` |

tokenは画面に表示しない形で入力し、ソースコードやGitで管理するファイルには書かないでください。

```bash
export MMT_API_URL='https://tracking.example.internal'
export MMT_PROJECT_ID='PROJECT_ID'
export MMT_EXPERIMENT_ID='EXPERIMENT_ID'
printf 'API token: '; read -r -s MMT_API_TOKEN; echo
export MMT_API_TOKEN
```

## Runを記録する

```python
import mado_tracking

with mado_tracking.start_run(name="lr-0.05", parameters={"learning_rate": 0.05, "epochs": 3}) as run:
    run.set_tags({"dataset": "training-v1"})
    for step in range(100):
        loss = train_one_step()
        run.log_metrics({"train.loss": loss}, step=step)
    run.log_artifact("model.bin")
```

- `start_run`は`MMT_PROJECT_ID`と`MMT_EXPERIMENT_ID`を使います。引数の`project_id=`・`experiment_id=`で指定することもできます
- 実験はIDの代わりに`experiment_name="whisper-small-finetune"`のように名前でも指定できます。その名前の実験が無ければ作ります（MLflowの`set_experiment`と同じ）。作るには`runs:write`が要り、削除した実験と同じ名前は使えません。`experiment_id`と一緒には渡せず、オフライン記録（`mode="offline"`）ではIDが要ります
- `kind=`で実行種別（`training`・`finetuning`・`inference`・`evaluation`・`processing`）を指定します。省略すると`training`です
- `with`を抜けるとRunは完了になります。途中で例外が起きた場合は、エラーをLogsに残して失敗になります
- metricsの値はNaNや無限大を受け付けません。新しいRunで`step`を省略すると0で記録します
- `log_artifact`は64MiB以上のファイルを分割して送り、途中で切れても呼び直せば続きから送ります。ディレクトリをまとめて送るときは`log_artifacts`を使います

記録したRunは、画面の［Experiments］で対象のExperimentを開くと一覧に出ます。

Workerで動くJobの中では、`start_run`は新しいRunを作らず、Jobに割り当てられたRunに記録します。

## 分布を記録する {#distributions}

言語ごとの時間やクラスごとの件数のような内訳は、`log_distribution`で1つのkeyにまとめて記録します。区間の長さやトークン長のような区間ごとの値は、`log_histogram`で記録します。記録した分布はRunの図に棒グラフと推移で表示します（[分布の図](/tracking/charts#distributions)）。

```python
import mado_tracking
from mado_tracking import count_histogram

with mado_tracking.start_run(name="preprocess", kind="processing") as run:
    for step, chunk in enumerate(chunks):
        kept_seconds, lengths = process(chunk)   # 言語ごとの秒数と、残した区間の長さ
        run.log_metrics({"kept_hours": sum(kept_seconds.values()) / 3600}, step=step)
        run.log_distribution(
            "kept_hours_by_language",
            {language: seconds / 3600 for language, seconds in kept_seconds.items()},
            unit="hours",
        )
        histogram = count_histogram(lengths, edges=[1, 2, 5, 10, 20, 30])
        run.log_histogram("segment_seconds", edges=histogram.edges, values=histogram.values, unit="seconds")
    run.log_distribution("eval/error_rate_by_language", {"ja": 0.08, "en": 0.05}, value_type="score")
```

- `log_distribution(key, values, step=None, unit=None, value_type="amount", timestamp=None)`の`values`は、ラベルと値のdictです。ラベルは文字列で、dictの順に並びます。`unit`は軸に添える単位です
- `value_type`は、時間や件数のような量なら`"amount"`（既定）、言語ごとの誤り率のような評価値なら`"score"`にします。図は評価値の分布を合計や割合にしません
- `log_histogram(key, edges=, values=, step=None, unit=None, timestamp=None)`の区間は`edges[i]`以上`edges[i+1]`未満で、最後の区間だけ上端を含みます。`edges`は`values`より1つ多くします。numpyの配列も渡せます
- `count_histogram(samples, bins=None, edges=None, weights=None)`は、標本を区間ごとに数えます。numpyが無くても動き、区間の決め方と数え方は`numpy.histogram`と同じです。標本が空のときは`bins`では範囲を決められないので、`edges`を渡します。記録ごとの棒を同じ横軸で比べるときは、固定の`edges`を渡します
- 値は有限で0以上です。負の値やNaN、上限（カテゴリと区間は1,000個、keyは250文字、ラベルは200文字、単位は32文字）を超えるものは、送る前にエラーになります
- 同じkeyとstepに同じ内容を送り直しても、記録は増えません。違う内容を送ると409エラーになります
- `timestamp`を省くと、APIが受け取った時刻で記録します（ローカルに記録するときは、記録した時刻）。渡すときは`2026-01-02T03:04:05Z`や`2026-01-02T12:04:05+09:00`のように、秒と時差まで書きます

`step`を省くと、次の2つのうち大きい方のstepで記録します。

- このRunで`log_metrics`したメトリクスの最大のstep（`run.current_step`）
- このRunでそのkeyに最後に記録したstepの次（初めてのkeyは0）

学習ではメトリクスのstepにそろい、メトリクスを記録しないまま同じkeyを続けて記録しても409エラーになりません。SDKはAPIにある記録のstepを、最初にstepを省いたときに1回だけ読みます。`mode="auto"`で再開したRunでは、再開の直後に読みます（API tokenに`read`が無ければ、stepを省いて記録したときに読みます）。オフラインでは手元の記録だけで数えます。

### MLflowで記録している学習に分布を足す {#mlflow-distributions}

MLflowのrun_idはmado ML TrackingのRunのIDと同じなので、そのIDでRunを開いて分布を記録できます。SDKの接続先とtoken（`MMT_API_URL`・`MMT_API_TOKEN`）も設定します。MLflowで記録したメトリクスはSDKの`current_step`に入らないため、MLflowと同じstepを`step=`で渡します。省くと0、1、2…と数えます。

```python
import mlflow
from mado_tracking import Client

client = Client()
with mlflow.start_run():
    run = client.get_run("<Project ID>", mlflow.active_run().info.run_id)
    for step in range(total_steps):
        loss, class_counts = train_one_step()   # class_countsはクラス名と件数のdict
        mlflow.log_metric("train.loss", loss, step=step)
        if step % 100 == 0:
            run.log_distribution("train/class_counts", class_counts, step=step, unit="count")
```

## システムメトリクスを記録する {#system-metrics}

![System metricsタブ。CPU、メモリ、ディスクの図が並ぶ](/images/tracking-system-metrics.png)

`system_metrics=True`を付けると、CPU・メモリ・ディスク・ネットワーク・GPUの使用量を一定間隔で記録します。

```python
with mado_tracking.start_run(name="lr-0.05", system_metrics=True, system_metrics_interval=15) as run:
    ...
```

- 間隔の既定は15秒、最短は1秒です
- 名前は`system.cpu.percent`、`system.memory.used_bytes`、`system.gpu.0.utilization_percent`のように`system.`で始まります。Runの［System metrics］タブに種類ごとの図で表示します
- GPUは`CUDA_VISIBLE_DEVICES`で見えているものだけを記録します。`psutil`やNVIDIAのドライバが無い項目は記録しません
- 環境変数`MMT_SYSTEM_METRICS=false`を設定すると、コードの指定があっても記録しません
- WorkerのJobの中では、Workerが同じ項目を記録するので起動しません

既定では記録しません。W&Bは既定で記録し、MLflowは既定で記録しない点が違います。

## 終わったRunに続きを記録する {#resume}

止めた学習を同じRunで続けるときは、`run_id`と`resume`を指定します。

```python
run = mado_tracking.start_run(run_id="RUN_ID", resume="must")
run.log_metrics({"train.loss": 0.12})   # 前回の最大step+1で記録される
run.finish()
```

| `resume` | 動作 |
| --- | --- |
| `"never"`（既定） | 常に新しいRunを作ります。`run_id`だけを渡すとエラーです |
| `"must"` | 既存のRunを開き直します。Runが無ければエラーです |
| `"allow"` | Runがあれば開き直し、無ければそのIDで新しく作ります（`experiment_id`と`name`が必要） |

- 再開したRunで`step`を省略すると、キーごとに前回の最大step+1から続けます。いまの最大stepは`run.last_step("train.loss")`で読めます
- 再開するたびに記録が残り、Runの図に「再開」の印が付きます。Runの詳細には実行区間（最初の実行、再開1、再開2…）が表示されます
- WorkerのJobで動いたRunは再開できません。途中から続けるには、checkpointから新しいRunとして再実行します（[学習の途中再開](/models/checkpoints)）
- システムメトリクスのstepは再開のたびに0から数えるので、前の区間と重なります

## オフラインで記録して後から送る

APIに届かないマシンでは、ローカルに記録しておき、つながるマシンから送ります。

```python
with mado_tracking.start_run(
    project_id="PROJECT_ID", experiment_id="EXPERIMENT_ID", name="offline-run",
    mode="offline", system_metrics=True,
) as run:
    run.log_metrics({"train.loss": 0.5}, step=1)
    run.log_artifact("model.bin")
```

`mode`の代わりに環境変数`MMT_MODE`でも指定できます。

| モード | 動作 |
| --- | --- |
| `online`（既定） | APIへ直接記録します |
| `offline` | APIに一度も接続せず、ローカルに記録します。`MMT_API_URL`と`MMT_API_TOKEN`は不要です |
| `auto` | APIへ記録し、接続できなくなったらそのRunだけローカルの記録に切り替えます |

記録は`MMT_OFFLINE_DIR`（既定は`~/.local/share/mado-tracking/offline`）にRunごとのフォルダで保存します。tokenは書き込みません。Artifactは既定でフォルダの中に複製するので、フォルダごと別のマシンへ移しても送れます。

APIに届くマシンで、接続先とtokenを設定してから`sync`を実行します。tokenには`runs:write`と`artifacts:write`が必要です。

```bash
mado-tracking sync --dry-run          # 送る予定の件数だけ表示（APIに接続しない）
mado-tracking sync                    # MMT_OFFLINE_DIRの全Runを送る
mado-tracking sync /path/to/offline   # 指定したフォルダのRunを送る
mado-tracking sync --project-id PROJECT_ID --prune   # 指定したProjectの分だけ送り、送り終えた記録を消す
```

- 途中で失敗しても、もう一度実行すれば続きから送ります。同じ記録を2回送っても、Run、metrics、分布は増えません
- 記録中のRunは飛ばします。終了していないRunは送りますが、実行中のまま残します
- 送れなかったRunがあると、終了コードは1になります

オフラインでは、モデル・データセットの登録、checkpoint、Runの再開は使えません。

## 関連する機能

- stepごとの音声・画像・表: [メディアの記録と聴き比べ](/tracking/media)
- 分布の棒グラフと推移: [分布の図](/tracking/charts#distributions)
- データセットのバージョンの分布: [データセット](/data/datasets#distributions)
- Sweepの試行で条件を読む`trial_parameters`: [Sweep](/tracking/sweeps)
- コマンドの一覧: [CLI](/reference/cli)
