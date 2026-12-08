---
title: データセット
description: データセットのバージョンを作り、Runの入力と出力に結び付ける。フォルダやRunの出力からバージョンを作り、workerが本体をコンピュータへ用意する。
---

# データセット

![データセットのバージョンとファイル一覧](/images/data-datasets.png)

データセットは、学習や評価に使うデータの集まりです。中身が変わるたびに新しいバージョンを作り、Runには「どのバージョンを使ったか」を記録します。バージョンは作成したあとに変更できないので、あとから同じバージョンで学習や評価をやり直せます。

バージョンの本体は、mado ML TrackingにArtifactとして保存したファイルか、外部の場所を指すURIのどちらかです。Runの入力にしたバージョンは、workerが実行の前にGPUマシンへ用意します。

## こんなときに向いています

- 手元の音声コーパスのフォルダを、そのままバージョンとして登録したい
- 推論の出力を、次の評価の入力に使えるバージョンとして残したい
- どのモデルバージョンがどのデータで学習したかを、Lineageでたどりたい
- GPUマシンからAPIへ直接つながらなくても、学習データをGPUマシンへ送りたい
- バージョンごとの言語の内訳や区間の長さの分布を、並べて比べたい

## バージョンの種類

| 種類 | 本体 | 作り方 |
| --- | --- | --- |
| Artifactを本体とするバージョン | 保存したArtifactの一覧。バージョンの一覧に「Artifact N件 · サイズ」と表示されます | フォルダから作る、Python SDK、Runの出力 |
| 参照のバージョン | URI（`s3://`、`https://`、`file://`など）とdigest。一覧に「参照（URI）」と表示され、ファイル数・大きさ・長さを記録していれば横に並びます | ［バージョンを作成］の［URIから作る］、Python SDKの`register_dataset(uri=…, digest=…)` |

Artifactを本体とするバージョンは、ファイルのパス、SHA-256、サイズの一覧から計算したdigest（`sha256:<hex>`）を持ちます。同じ中身のファイルを上げ直すと、同じdigestになります。URIは`mmt-dataset://<バージョンのID>`です。

1つのバージョンのファイル数は10万件までです。

## データセットを登録する

1. サイドバーの［Datasets］を開きます
2. ［データセットを登録］を押します
3. ［名前］（必須）、［Namespace］、［説明］を入力して保存します

Namespaceは、データセットを分類する名前です（例: `voice`）。［データセットを登録］は、editor以上のユーザーに表示されます。

データセットを選ぶと、名前の下にNamespaceと説明が出ます。説明はあとから、名前の横の［⋯］→［説明を変更］で直せます（editor以上）。名前は変えられません。SDKが名前でデータセットを探すためです。

## フォルダからバージョンを作る

ブラウザで選んだフォルダの中身をArtifactとしてアップロードし、全部の保存が終わったらバージョンを作ります。

1. 一覧でデータセットを選び、［バージョンを作成］から［フォルダから作る］を選びます
2. ［フォルダを選ぶ］を押すか、フォルダをドロップします
3. 必要なら次の項目を入力します
   - ［バージョン（空なら自動採番）］: 空欄なら、`1`、`2`のように整数で採番します
   - ［親のバージョン］: このバージョンの元になったバージョン。このデータセットの最新のバージョンに、はじめからチェックが付いています。親にしないときは外します。バージョンが多いときは、上の欄で絞り込めます
   - ［Metadata（JSON）］: 例`{"language": "ja", "sampleRate": 16000}`
4. ［アップロードしてバージョンを作成］を押します

アップロードは[大きなファイルのアップロード](/data/uploads)と同じ方法で送ります。進み具合は、フォルダ全体の棒（件数・バイト数・残り時間）と、送信中・一時停止・失敗のファイルの行だけで表示します。待機中と完了のファイルは件数だけを出します。行の名前は、データセットの中のパスです。

一部のファイルを送れなかった場合は、バージョンを作らずに止まります。［残りのファイルを再送］で送り直すか、［残りのファイルを除いてバージョンを作成］を選びます。バージョンの作成だけが失敗した場合は、［バージョンの作成を再試行］を押します。ファイルを送り直す必要はありません。

### 途中で止まったフォルダのアップロード

再読み込みや回線の切断、ダイアログを閉じたことで、バージョンを作る前に止まったアップロードは、もう一度［バージョンを作成］から［フォルダから作る］を開くと「途中のフォルダのアップロード」に出ます。行には始めた日時、保存済みのファイルの件数と大きさ、送りかけの大きなファイル（自分が送っていたもの）が出ます。

- 続きを送る: 行の［続きを送る］で同じフォルダを選ぶか、上の［フォルダを選ぶ］で同じフォルダを選びます。前回と同じパス・大きさのファイルがあると「〜に始めたアップロードの続きとして送ります」と出て、ボタンが［続きを送ってバージョンを作成］に変わります。始めると、保存済みのファイルの中身（SHA-256）を手元のファイルと照合し、同じものは送り直さずにそのまま使います。照合している間は［照合をやめる］で止めて、始める前の状態に戻せます（まだ何も送っていません）。送りかけの大きなファイルは、サーバーにあるpartの続きから送ります。続きにせず別に送るときは［新しく送る］を押します
- 破棄: ［破棄］を押し、確認で［破棄］を押すと、保存済みのファイルのうちどのバージョンにも使われていないものを削除し、送りかけのアップロードを取り消します。保存済みのファイルを削除できるのはProject adminです。editorには［破棄］の代わりに「保存済みのファイルを消せるのは Project admin です」と出ます（送りかけだけのものは、editorも破棄できます）。モデルバージョン・コードバージョン・checkpointが使っているファイルは削除せずに残し、その件数と理由、残したファイルをArtifactsの一覧で見るボタンを出します。残したファイルがある間は、その行も一覧に残ります

保存済みのファイルは、Artifactsの一覧では「データセット 〈名前〉 途中のアップロード」として出ます。

作ったバージョンは、一覧で選ぶと表の下に詳細が出ます。見出しはバージョン名で、その横に［ファイル数・サイズ・長さを編集］と［このバージョンを削除］があります。表のURIとDigestは見分けられる長さに縮めてあり、詳細には全体と［コピー］が出ます。詳細には「ファイル数」「合計サイズ」「長さの合計」とファイルの一覧も表示されます（分からない値は「—」）。ファイルを選ぶと、Artifactと同じようにプレビューできます。

Runの出力から作ったバージョンには、SDKの例のように`run-<RunのID>`という名前のものがあります。画面では、そのRunの名前を使って「Run「学習 1」」のように表示します（保存した名前は変わりません。名前にポインタを重ねると表示されます）。Runが見つからないときは、IDを先頭の8桁に縮めて表示します。

## Python SDKでバージョンを作る

`register_dataset`の`files`にフォルダを渡すと、中身をアップロードしてバージョンを作ります。`dataset_id`を省略すると、`name`でデータセットを新しく作ります。

```python
from mado_tracking import Client

with Client() as client:
    version = client.register_dataset(
        "<Project ID>",
        name="speech-corpus",
        namespace="voice",
        files="data/speech",
        metadata={"language": "ja"},
    )
```

既存のデータセットにバージョンを足すだけなら、`upload_dataset_directory`を使います。

```python
from mado_tracking import Client
from mado_tracking.dataset_upload import upload_dataset_directory

with Client() as client:
    version = upload_dataset_directory(
        client, "<Project ID>", "<Dataset ID>", "corpus/",
        version=None,                 # Noneなら整数で自動採番
        metadata={"language": "ja"},
        schema={"sampleRate": 16000},
    )
```

SDKは、ファイルごとにSHA-256とサイズで同じ中身の保存済みArtifactを探し、見つかればアップロードせずにそれを使います。前のバージョンと大半のファイルが同じなら、変わったファイルだけを送ります。途中で止まった場合も、もう一度実行すると保存していないファイルだけを送ります。

`files`を使うときは、`uri`、`digest`、`source_run_id`、`parent_dataset_version_ids`を指定しません。

## URIを参照するバージョンを作る

ファイルを保存せずに、外部の場所を指すバージョンを作るときは、データセットを選んで［バージョンを作成］から［URIから作る］を選び、次の項目を入力します。

| 項目 | 入力する値 | 例 |
| --- | --- | --- |
| バージョン | バージョンの名前（必須） | `2026-10` |
| URI | データの場所（必須）。`s3://`（バケットとキー、またはフォルダ）、`https://`（1つのファイル）、`file://`（実行先のコンピュータ上のパス） | `s3://corpus/speech/2026-10/` |
| ストレージ接続 | URIが`s3://`で、サイトがmado S3 Data Catalogに接続済みのときだけ出ます（必須）。その場所があるmado S3 Data Catalogのストレージ接続です（[Plugins](/admin/plugins#ストレージ接続を選んで登録する)） | `on-premises (onprem)` |
| Digest | 中身のSHA-256（必須）。`sha256:`と64桁の小文字の16進数で書きます。`sha256:`は省けるので、`sha256sum`の結果の64桁をそのまま貼っても構いません。入力した形のまま保存します。大文字や桁数の違うもの、ほかの算法（`sha512:`など）は「digestは sha256:<64桁の小文字16進数>（sha256:は省略可）の形で指定してください」と断られます。手元に同じファイルがあれば、［手元のファイルから計算］で選ぶとブラウザの中で計算して入れます（ファイルは送りません。大きなファイルでも画面は止まらず、進み具合が出ます） | `sha256:<64桁の16進数>`、または`sha256sum`の結果の64桁 |
| 親のバージョン | 元になったバージョン | |
| 生成元Run | このバージョンを作ったRun | |
| Schema（JSON）、Metadata（JSON） | 任意のJSON | `{"columns": ["audio", "text"]}` |

### ファイル数・大きさ・長さを記録する

参照のバージョンはファイルの一覧を持たないことが多く、そのままではファイル数や大きさが分かりません。処理の途中で増えていく置き場所（例: `s3://example-bucket/copies/`）を参照のバージョンにしておくときは、ファイル数、合計サイズ、音声や動画の長さの合計を記録できます。記録した値は、バージョンの一覧と詳細に出ます。

- 画面: バージョンを選び、［ファイル数・サイズ・長さを編集］を押します（editor以上）。合計サイズはバイト、長さの合計は時間で入れます。空欄にすると「分からない」に戻ります。書き換えた欄だけを送ります
- API: 作成の`POST /api/projects/<Project ID>/datasets/<Dataset ID>/versions`に`fileCount`・`totalSize`・`durationSeconds`（秒）を付けるか、あとから`PATCH /api/projects/<Project ID>/datasets/<Dataset ID>/versions/<Version ID>/statistics`で直します。`null`を送ると消えます
- OpenLineage: `mmt_datasetVersion`のfacetに同じ項目を付けます。同じ`runId`で同じバージョンを送り直すと、ファイルの一覧を持たない参照のバージョンでは、記録した値を新しい値に書き換えます

ファイルの一覧を持つバージョン（Artifactを本体とするバージョンと、一覧つきの参照のバージョン）のファイル数と合計サイズは一覧から決まるので、変えられません。長さの合計はどのバージョンでも直せます。直した記録は監査ログに「データセットバージョンのファイル数・サイズ・長さの変更」として残ります。

置き場所から、それを含む参照のバージョンを探すには`POST /api/projects/<Project ID>/dataset-versions/by-location`（`{"uri": "s3://example-bucket/copies/part-0001.wav"}`）を使います。`/`で終わる置き場所のバージョンは、その下のファイルやフォルダにも当たります。このProjectへデータセットを共有しているProjectのバージョンも探します。ファイルの一覧を持つバージョンは探さないので、ファイルの名前で探します（`POST /api/projects/<Project ID>/dataset-versions/files-by-name`）。

## Runの出力からバージョンを作る

推論や前処理のRunが出力したファイルを、そのまま次のRunの入力に使えるバージョンにできます。Runの出力から作ったバージョンは、生成元のRunが記録され、Lineageの「データ出力」の線でつながります。

- Taskで実行するコードでは、`/mmt/outputs/result.json`（version 2）の`datasets`で出力を宣言します。workerが出力ファイルを保存したあとに、整数で採番したバージョンを登録します。宣言はRunごとに64件までです
- Python SDKでは、`run.register_output_dataset(version=, uri=, digest=)`で参照のバージョンを登録します。親のバージョンには、Runの入力のバージョンが入ります。digestは画面と同じく`sha256:`と64桁の小文字の16進数です（`sha256:`は省略可）
- APIでは、`POST /api/projects/<Project ID>/datasets/<Dataset ID>/versions`の`content`に`{"kind": "artifacts", "fromRunArtifacts": {"runId": "<Run ID>", "prefix": "outputs/audio"}}`を指定すると、RunのArtifactのうち`prefix`の下にあるファイルでバージョンを作ります

`result.json`の書き方は[Taskとコードバージョン](/models/tasks)を参照してください。推論のRunの出力を評価のRunへ自動で渡す方法は[自動実行](/models/automation)にあります。

## どのRunで使ったかを確かめる

バージョンを選ぶと、詳細の下に「このバージョンを入力にしたRun」が出ます。Run名を押すとそのRunへ移ります。［Lineageで見る］を押すと、[Lineage](/models/registry)をこのバージョンの前後2段だけに絞って表示します（親のバージョン、入力にしたRun、そのRunが作ったモデルなど）。［全体を表示］で元に戻ります。

## バージョンの分布 {#distributions}

バージョンの中身の内訳（言語ごとの時間、区間の長さのヒストグラムなど）を、keyごとに1つ付けられます。バージョンを選ぶと、詳細の「分布」の節にkeyごとの棒グラフが出ます。

- ［比べるバージョン］で同じデータセットのほかのバージョンを7つまで選ぶと、並べて比べられます。バージョンごとの表示と合計、値と割合を切り替えられます。言語ごとの誤り率のような評価値の分布は合計しません
- 分布の無いバージョンに作成元のRunがあれば、そのRunの最新の分布を「作成元のRunの分布」として表示します。同じ内訳をバージョンに付け直す必要はありません
- 計算を誤った分布は［分布を削除］で削除してから付け直します。削除は監査ログに残ります

分布はPython SDKかAPIで付けます。付ける・削除するにはProjectのeditor以上と、API tokenの`registry:write`が必要です。アーカイブしたデータセットのバージョンにも付けられます。Jobの中で動くコード（Job token）は、そのJobのRunを作成元にして登録したバージョンにだけ付けられます。前処理のJobが出力を登録し、その統計を続けて付ける使い方です。

```python
from mado_tracking import Client, count_histogram

with Client() as client:
    client.log_dataset_version_distribution(
        "<Project ID>", "<Dataset ID>", "<バージョンのID>",
        key="language_hours", values={"ja": 120.5, "en": 310.0}, unit="hours",
    )
    lengths = count_histogram(segment_seconds, edges=[1, 2, 5, 10, 20, 30])
    client.log_dataset_version_histogram(
        "<Project ID>", "<Dataset ID>", "<バージョンのID>",
        key="segment_seconds", edges=lengths.edges, values=lengths.values, unit="seconds",
    )
```

- 値の決まり（0以上、`value_type`の量と評価値、ヒストグラムの区間）は、Runの分布と同じです（[分布を記録する](/tracking/sdk#distributions)）
- 同じkeyに同じ内容を送り直しても増えません。違う内容を送ると409エラーになるので、`delete_dataset_version_distribution`で削除してから付け直します
- 付けた分布の一覧は`dataset_version_distributions`で読めます
- APIは`POST /api/projects/<Project ID>/datasets/<Dataset ID>/versions/<バージョンのID>/distributions`です

## Runの入力にする

Taskの実行や自動実行のruleで、入力にするデータセットのバージョンを選びます。workerは実行コードを起動する前に、バージョンの本体をGPUマシンの作業ディレクトリへ用意し、中身を確かめます。

| バージョン | workerが行うこと |
| --- | --- |
| Artifactを本体とするバージョン | ファイルを取得し、digestと各ファイルのSHA-256、サイズを照合します |
| `file://`の参照 | コンピュータにあるパスをそのまま使います。コピーしません |
| `https://`の参照 | 認証なしで1つのファイルを取得します。digestがSHA-256なら照合します |
| `s3://`の参照 | コンピュータの環境変数`AWS_ACCESS_KEY_ID`、`AWS_SECRET_ACCESS_KEY`、`AWS_ENDPOINT_URL_S3`などで認証して取得します |
| `urn:`、`mmt-artifact:`の参照 | 取得しません |

用意できなかった場合（取得の失敗、照合の不一致、対応していないURI）は、実行コードを起動せずにJobを失敗にします。理由はRunの［Logs］に表示されます。

`file://`の参照と、モデルのバージョンの重みの`file://`は、DockerやApptainerで動くJobでも、コンピュータで実行に使うユーザーが読めるファイルをそのままコンテナに入れます。参照のバージョンはProjectのeditorが作れるので、コンピュータを複数のProjectで使うときは、そのユーザーが読めるファイルに気をつけてください。

実行コードは、環境変数`MMT_INPUT_DATASET_DIRS`（バージョンのIDとディレクトリのJSON）で本体の場所を知ります。ディレクトリは読み取り専用です。

```python
import json, os, pathlib

for version_id, directory in json.loads(os.environ.get("MMT_INPUT_DATASET_DIRS", "{}")).items():
    for wav in sorted(pathlib.Path(directory).rglob("*.wav")):
        ...
```

DockerやSingularity、Apptainerで動かす場合、本体は`/mmt/datasets/<バージョンのID>`に置かれます。

### コンピュータへの送り方とキャッシュ

コンピュータの編集画面で、［データセットの転送］と［データセットのcache上限（GiB）］を設定します。

| データセットの転送 | 内容 |
| --- | --- |
| workerが中継する（既定） | workerがAPIから取得し、まとめてGPUマシンへ送ります。GPUマシンからAPIへつながらなくても使えます。worker側にも一時的にバージョン1つ分の空き容量が必要です |
| コンピュータがAPIから直接取得する | GPUマシンがJob限定のtokenでAPIから取得します。GPUマシンからAPIへつながる必要があります |

取得した本体は、コンピュータの`<作業ディレクトリ>/.mmt-cache/datasets/`にキャッシュします。同じバージョンを使う次のJobは、取得し直さずにキャッシュを使います。キャッシュの合計がcache上限（既定100 GiB）を超えると、最後に使った日時が古いものから削除します。実行中のJobが使っているバージョンは削除しません。1つのバージョンがcache上限より大きい場合は、Jobを失敗にします。

コンピュータの設定は[SSH・Localのコンピュータ](/compute/targets)を参照してください。

## 以前のバージョンでmado S3 Data Catalogから取り込んだデータ

v0.5.4まではmado S3 Data Catalogのデータセットのバージョンを取り込めました。取り込んだバージョンは参照のバージョンとしてそのまま残り、Runの入力に使えます。バージョンを選ぶと、「外部参照」にmado S3 Data Catalogでの識別子、Namespace、名前、バージョンが出ます。mado S3 Data Catalogの画面へのリンクは出しません。新しく取り込むことはできず、Runをmado S3 Data Catalogへ送ることもありません（[Plugins](/admin/plugins)）。

## 使わなくなったデータセット

データセットは削除できません。バージョンは、どこからも使われていなければ削除できます。URIを打ち間違えたバージョンなどは、バージョンを選んで［このバージョンを削除］を押し、確認で［削除する］を押します（Editor以上）。Runの入力・出力、ほかのバージョンの親、Task・自動実行ルール・フックの入力などから使われているときは、「このバージョンは使われているため削除できません（Runの入力 1件）」のように、何が使っているかを表示して断ります。削除しても、URIの先のデータとArtifactは消えません。APIでは`DELETE /api/projects/<Project ID>/datasets/<Dataset ID>/versions/<バージョンのID>`です。

使わなくなったデータセットは、名前の横の［⋯］→［アーカイブ］で、確認のあとアーカイブします（editor以上）。アーカイブしたデータセットのバージョンは、新しいRun・Task・自動実行ルール・フックの入力に選べなくなります。作成済みのRunの記録とバージョンはそのまま残ります。アーカイブしたデータセットは開いたままになり、アーカイブしたことを知らせます。一覧からは既定で隠れ（開いている間は出ます）、［アーカイブ済みも表示］で出します。データセットが10件を超えると、一覧の上に名前とnamespaceで探す欄が出ます。一覧は30件ずつ並び、［さらに読み込む］で続きを出します。戻すときは［⋯］→［アーカイブを解除］です。APIでは`PATCH /api/projects/<Project ID>/datasets/<Dataset ID>`に`{"archived": true}`（解除は`false`）を送ります。

バージョンが参照しているArtifactは、バージョンがある限り削除できません。

## 関連するページ

- [大きなファイルのアップロード](/data/uploads)
- [Artifact](/data/artifacts)
- [自動実行](/models/automation)
- [SSH・Localのコンピュータ](/compute/targets)

## 登録済みの版に生成元を追加する {#add-existing-parents}

過去の加工音声や生成設定を照合して、親の登録漏れが分かったときに使います。版を作り直さず、現在の版ID・保存先・ハッシュと、学習Runからの参照を保ったまま親を補足できます。

1. Datasetsで対象のバージョンを開き、［親のバージョンを追加］を押します。
2. 照合済みの親のバージョンを選び、追加する理由とJSON形式の照合根拠を入力します。
3. 保存後、［親］と［親の追記履歴］に表示されることを確認します。Lineageとモデルの学習元からも生成元を辿れます。

照合根拠には保存済み設定、参照先、SHA-256、件数などを記録します。未知の生成者や日時を推測で埋めないでください。学習中に利用データを切り替えた記録は、Runの［学習データの履歴］で別に管理します。

同じProjectの親だけ追加でき、循環する関係は拒否されます。同じ親を再送しても重複せず、最初の理由・根拠・追加した人・日時を保持します。追加した親と、訂正履歴を持つ版は削除から保護されます。編集はProjectのeditor以上、API tokenは`registry:write`が必要です。

```python
client.add_dataset_version_parents(
    project_id, dataset_id, feature_version_id,
    parent_dataset_version_ids=[processed_audio_version_id],
    reason="保存済みの生成設定から、親の登録漏れを確認",
    evidence={"recipe": "保存済み設定の参照", "archive_count": 32},
)
```
