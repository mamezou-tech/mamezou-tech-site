---
title: Excel設計書を自前vLLM×DoclingでAsciiDoc化！結合セルも崩さずLLM入力とPDF印刷を両立する
author: kazuyuki-shiratani
date: 2026-12-21
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags: [AWS, vLLM, LLM, Python, 生成AI, スポットインスタンス, Docling, AsciiDoc, Excel, advent2026]
image: true
---

これは[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/) 第21日目の記事です。

## はじめに

これは、現場で直面した課題から思いついた構成を、好奇心のままに組み立てて検証してみた実践メモです。

生成AIを開発案件へ適用する際、避けて通れないのが既存ドキュメントの扱いです。とくに日本の開発現場では、いわゆる「Excel方眼紙」をベースに、結合セルやオートシェイプで図解を描き込んだ設計書が数多く存在します。こうした設計書をLLMへ読み込ませるため、手作業でMarkdownへ書き直す作業にかなりの時間を費やしてきました。

そこで今回は、これまでに構築してきた自前AWSスポットGPU環境をベースに、複雑なExcel設計書を自動で **AsciiDoc** 形式へ変換するパイプラインを組みました。インフラは 48GB VRAM を備える `g6e.xlarge`（NVIDIA L40S）へ拡張しています。

:::info
**関連する過去の検証記事（自前vLLM基盤の構築プロセス）**  
* **第1回**: [AWS×UserDataでvLLMを自動起動！停止時コストほぼゼロのローカルLLM環境](/blogs/2026/09/16/vllm_autolaunch/)
* **第2回**: [自前vLLMをOpen WebUI経由でVS Code（Cline）に接続！トークンフリーで開発する](/blogs/2026/09/29/vllm_openwebui_cline/)
* **第3回**: [EC2スポットインスタンス×vLLMでGPUコストを大幅削減する](/blogs/2026/10/02/vllm_spot_instance/)
* **第4回**: [EC2スポット×vLLMをSSMでセキュア化！ポート開放ゼロで繋ぐ](/blogs/2026/10/09/vllm_ssm_zero_inbound/)
* **第5回**: [vLLM起動をAWS Lambda化！最安スポット探索と自動フォールバック](/blogs/2026/10/14/vllm_lambda_broker/)
* **第6回**: [TerraformでマルチリージョンGPU推論基盤を一括コード化する](/blogs/2026/10/20/vllm_terraform_iac/)
:::

---

## なぜ「そのままLLM」ではなく「PDF化 × VLM × AsciiDoc」なのか

Excelファイルを直接テキスト抽出してMarkdown化する一般的な手法には、構造的な限界があります。

### 1. Excel方眼紙・結合セル・図解の壁

Pythonの `openpyxl` 等で `.xlsx` を直接パースすると、セルの位置情報や罫線による視覚的なグルーピングが失われます。たとえば、狭いセル幅を並べた方眼紙シートに結合セルでボックスを描き、矢印記号で繋いだ処理フロー図では、テキストだけを抜き出しても処理の前後関係や分岐条件を復元できません。

一度 **LibreOffice** などでPDFへレンダリングすれば、人間が画面で見ている「完成されたレイアウト画像」として固定できます。そのページ画像を **VLM（Vision-Language Model）** に見せることで、罫線の意味や縦横のセル結合を視覚的に解釈させる構成にしました。

### 2. Markdown vs AsciiDoc の比較

変換先のテキストフォーマットには、Markdownではなく **AsciiDoc** を選定しました。現場運用の観点で比較すると、以下の違いがあります。

| 比較軸 | Markdown | AsciiDoc |
| :--- | :--- | :--- |
| **結合セル（colspan/rowspan）** | 標準記法になくHTMLタグ混在が必要 | `2+\|` や `.3+\|` の標準記法で表現可能 |
| **印刷・PDF出力品質** | CSS調整が必要で体裁が崩れやすい | `asciidoctor-pdf` で目次・表紙付き印刷が可能 |
| **Gitでの差分管理** | プレーンテキストで扱いやすい | プレーンテキストで扱いやすい |
| **LLMへの入力適性** | 構造が単純でトークン効率が良い | 見出しや表構造が明確でLLMも問題なく解釈可能 |

設計書を「LLMのコンテキスト」としてだけでなく、「そのままA4印刷やレビューにも使える正本」として管理し直すなら、結合セルをネイティブに表現できるAsciiDocが適しています。

### 3. 社外秘の設計書を自社管理環境で処理する優位性

実務の設計書には顧客固有の業務ロジックやシステム構成が含まれます。Amazon Bedrock や Vertex AI などの閉域マネージド API で対応できる案件も多くあります。一方、共有推論サービス自体の利用を避け、自社管理インスタンス上で完結させたいケースも残ります。

[以前、構築したTerraform基盤](/blogs/2026/10/20/vllm_terraform_iac/)を使えば、インバウンド通信を完全に閉じたまま **AWS SSMポートフォワード経由** で自前のEC2スポットインスタンス（`g6e.xlarge`）へ直結できます。処理が終わればインスタンスを破棄するだけのエフェメラル構成のため、機密設計書を安全な閉域環境で処理しつつ、待機コストも抑えられます。

---

## まずは Docling 単体（vLLM なし）で試してみた

いきなり GPU サーバーや VLM を繋ぐ前に、まずはオープンソースの文書解析ライブラリ **Docling** 単体（CPU 処理のみ）でどこまで変換できるかを試しました。

### 1. 検証用ダミーExcel設計書の作成

本記事の検証では、実在のシステムや顧客情報とは無関係な仮想の設計書を独自に作成しました。`openpyxl` により、「注文管理システム 概要設計書」という3シート構成のサンプルブック（`order_management_design.xlsx`）を生成しています。

1. **表紙・変更履歴シート**: 結合セルによるタイトル枠と変更履歴テーブル
2. **画面項目定義シート**: 2段横結合ヘッダー（「入力制約」配下に「必須 / データ型 / 最大桁数」）とカテゴリ列の縦結合、セル内改行を含む定義表
3. **処理フローシート**: Excel方眼紙（狭い均一セル）に結合セルのボックスと記号矢印、分岐条件を描画した業務フロー図

あわせて Excel 側へ「A4横・横幅1ページ収め」の印刷設定を適用し、PDF化時の表分断を防いでいます。

![サンプルExcelの画面項目定義シート](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/sample_excel_screen_spec.png)

![サンプルExcelの処理フローシート](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/sample_excel_flow.png)

### 2. Docling 単体での解析実行

Docling の標準 `DocumentConverter` を使うと、外部の LLM を一切呼ばずにローカル環境だけで文書をパースできます。Excel の直接入力だけでなく、中間 PDF に向けた標準レイアウト解析パイプラインも動作します。

```python
from docling.document_converter import DocumentConverter

# GPU / vLLM を使わない Docling 単体変換
converter = DocumentConverter()
conv_result = converter.convert(input_path)
html_output = conv_result.document.export_to_html()
```

用意した CLI では `--mode docling_native` を指定できます。これにより Word（`.docx`）、PowerPoint（`.pptx`）、中間 PDF を Docling 単体で処理します。

```bash
# Docling単体モードで中間PDFやOffice文書を変換
python -m src.converter \
  --input samples/order_management_design.pdf \
  --mode docling_native \
  --output-dir samples
```

### 3. Docling 単体で「できたこと」と「できなかったこと」

サンプル設計書および関連する Office 文書（`.docx` / `.pptx`）を Docling 単体で検証した結果、得られた特性は次の通りです。

**Docling 単体でできたこと**

* **GPU 不要での高速変換**: 外部推論サーバーを立ち上げず、CPU 処理のみで構造化 HTML と AsciiDoc を高速（1ページ数秒程度）に生成できる。
* **定型表と本文の安定抽出**: 表紙・変更履歴・一般的な仕様一覧表であれば、テキストの取りこぼしなく表組みへ変換できる。
* **Word / PowerPoint との親和性**: 箇条書きや標準テーブルが中心の `.docx` 要件定義書や `.pptx` 提案書も、同じインターフェースで綺麗に構造化できる。

**Docling 単体でできなかったこと・限界**

* **Excel 方眼紙での空セル膨張**: `.xlsx` を直接読み込むと、方眼紙の細い列グリッドがそのまま反映されて巨大な空セル表になりやすい。
* **複雑な結合セルの再現ズレ**: 2段結合ヘッダーや縦結合を含む定義表を PDF 経由で解析すると、結合範囲がズレたまま出力されやすい。
* **方眼紙フロー図のコード化不可**: セル枠線と矢印記号で描いた処理フロー図は断片テキストや崩れた表として出力され、Mermaid 構文のような意味ある図解へ変換できない。

実際にサンプル PDF（3シート）を `docling_native` で処理したところ、合計 `19.22s` で完了したものの、ログに次の警告が出力されました。

```text
MatchingPostProcessor WARNING  1 of 69 pdf cells matched neither a row nor a column band of the 10x7 grid and were dropped from the table
```

出力された AsciiDoc（抜粋）では、縦結合の「ヘッダ部」「明細部」が隣の「項目名」列へ混入し、「フッタ部」のラベルも欠落しました。さらに処理フローシートの図形は丸ごと消失し、下部の注記だけが残っています。

```asciidoc
|
| ヘッダ部 希望納期
| delivery_date
...
|
| 明細部 注文数量
| quantity
...
== 業務処理フロー：注文確定・在庫引当・決済与信連携

[NOTE]
====
注記：在庫API・決済GWの通信タイムアウト発生時は最大2回リトライし、復旧しない場合は整合性維持のため仮引当データを必ず解放 する。
====
```

このように、文字と標準的な表の抽出なら Docling 単体でも十分実用的です。しかし、方眼紙フロー図や複雑な結合表を人の目と同じように解釈するには VLM の視覚認識が必要になります。そこで、自前 vLLM 上の VLM を Docling に繋ぐ構成へ発展させました。

---

## 自前 vLLM × Docling のアーキテクチャと技術選定

VLM 連携を含めた全体の変換パイプラインは以下の流れで構成しています。

![自前 vLLM × Docling の全体アーキテクチャ](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/architecture.drawio.svg)

### Docling と変換処理を EC2 側へ同居させた理由

当初は手元 PC で Docling を動かし、SSM 経由で EC2 の vLLM（`:8000`）へ画像を送信する構成も検討しました。しかし、今回は **Docling と `asciidoctor-pdf` を FastAPI で API 化し、GPU インスタンス上へ同居させる構成** を選びました。

1. **VRAM は競合しない**: `ApiVlmOptions` を使う場合、推論はすべて vLLM 側が担う。Docling 側は PDF 画像化と HTTP 通信のみを担当し、L40S（48GB）の VRAM を奪わない。
2. **画像転送の通信負荷を削減**: ページごとの高解像度 Base64 画像が EC2 内部の `127.0.0.1:8000` で完結する。手元から送るのは中間 PDF（または `.xlsx` 本体）のみとなり、通信量が軽くなる。
3. **手元環境の構築が不要**: FastAPI サーバーをコンテナ化しておくことで、利用者の PC へ `asciidoctor-pdf` や日本語フォントを一式導入せずに済む。

### Docling VlmPipeline と Qwen3-VL-32B-Instruct-FP8 の採用理由

VLM 連携基盤にも **Docling** を継続採用しました。`VlmPipeline` と `ApiVlmOptions` により、PDFの各ページが自動レンダリングされ、OpenAI互換API（`/v1/chat/completions`）へ送信されます。通常資料（`.docx` / `.pptx`）と図解入り設計書を同一パイプラインで切り替えられる点も利点です。

インスタンスには `g6e.xlarge`（4 vCPU / NVIDIA L40S 48GB）を使いました。従来の `g6.xlarge` と同じ G 系 4 vCPU クォータ枠のまま VRAM を倍増できるため、32B クラスの VLM を単一 GPU へ搭載できます。

VLMモデルには、48GB VRAM の L40S 1枚へ収まる **`Qwen/Qwen3-VL-32B-Instruct-FP8`** を選定しました。約32〜34GB の FP8 モデルとして動作し、日本語OCRと表構造の認識精度に優れています。可変解像度への対応力も優れており、小さな注記番号（`※1` など）や細かい表組みを潰さずに読み取れます。

### なぜHTML経由で決定論的にAsciiDocへ変換するのか

VLMへ「直接AsciiDocを出力してください」と指示するアプローチも考えられますが、結合セルが多い表では `2+|` や `.3+|` の構文ズレやパイプ記号の抜けが起きやすくなります。

そこで本パイプラインでは、Doclingの `ResponseFormat.HTML` を使ってVLMにセマンティックHTMLを出力させます。`rowspan` や `colspan` 付きの `<table>` と図解用の Mermaid ブロックを抽出します。そのうえで後段の Python コード（`adoc_exporter.py`）により決定論的にAsciiDoc記法へ変換する2段階方式をとりました。HTMLの `rowspan` / `colspan` は多くのVLMが学習済みのため出力が安定し、AsciiDoc側の厳密な構文ルールはPython側で確実に担保できます。

---

## vLLM 連携の実装と動作確認

### 1. AWS側での vLLM と FastAPI コンテナの同居起動

[以前の記事](/blogs/2026/10/20/vllm_terraform_iac/)で作成した `startup.sh` をベースに、VLM と変換 API を同時起動する `startup_vlm.sh` を用意しました。L40S（48GB）で 32B-FP8 モデルを安定稼働させるため、メモリ上限や KV キャッシュ形式を調整しています。

```bash
# 1) vLLM コンテナ起動 (Qwen3-VL 対応のため vLLM v0.11.0 以上を使用)
docker run -d \
    --name "vllm-server" \
    --restart unless-stopped \
    --gpus all \
    --ipc=host \
    -p "8000:8000" \
    -v "${LOCAL_MODEL_ROOT}:/models" \
    "${DOCKER_IMAGE}" \
    --model "/models/Qwen/Qwen3-VL-32B-Instruct-FP8" \
    --served-model-name "Qwen/Qwen3-VL-32B-Instruct-FP8" \
    --tensor-parallel-size 1 \
    --gpu-memory-utilization 0.92 \
    --kv-cache-dtype fp8 \
    --max-model-len 8192 \
    --max-num-seqs 2 \
    --limit-mm-per-prompt '{"image": 2, "video": 0}' \
    --mm-processor-kwargs '{"max_pixels": 1003520}' \
    --trust-remote-code

# 2) FastAPI + Docling + asciidoctor-pdf 変換APIコンテナ起動
docker run -d \
    --name "docling-api" \
    --restart unless-stopped \
    --network host \
    -e VLLM_API_BASE="http://127.0.0.1:8000/v1" \
    -e VLLM_MODEL_NAME="Qwen/Qwen3-VL-32B-Instruct-FP8" \
    -e API_PORT="8080" \
    -v "/data/docling_jobs:/tmp/docling_jobs" \
    "${API_DOCKER_IMAGE}"
```

静止画（PDFページ）のみを扱うため `--limit-mm-per-prompt` で `video: 0` を指定し、動画フレーム用のメモリ予約を省いています。さらに L40S の Ada Lovelace 世代向け FP8 演算と `--kv-cache-dtype fp8` により、KV キャッシュ用メモリを半減させました。変換 API コンテナは `--network host` で起動し、EC2 内部の `http://127.0.0.1:8000/v1` へ低遅延で接続します。

### 2. Docling VlmPipeline と FastAPI エンドポイント

Python側の `docling_vlm.py` では、同居するvLLMエンドポイントを呼び出します。そのため `VlmPipelineOptions` に `enable_remote_services=True` を設定しています。

```python
vlm_options = ApiVlmOptions(
    url=config.chat_completions_url,
    headers={"Authorization": f"Bearer {config.vllm_api_key}"},
    params={
        "model": config.vllm_model_name,
        "max_tokens": config.vllm_max_tokens,
        "temperature": 0.0,
        "repetition_penalty": config.vllm_repetition_penalty,
    },
    prompt=VLM_HTML_PROMPT,
    timeout=config.vllm_timeout,
    concurrency=config.vllm_concurrency,
    scale=config.docling_image_scale,  # 2.0 ≒ 144 DPI
    response_format=ResponseFormat.HTML,
)

pipeline_options = VlmPipelineOptions(
    enable_remote_services=True,
    vlm_options=vlm_options,
)
```

`VLM_HTML_PROMPT` では、VLM に対する HTML 出力規約として以下3点を指示しています。

* **表構造の維持**: セル結合は省略せず、`rowspan` と `colspan` を付与した `<table>` タグで出力する。
* **図解のコード化**: 罫線や矢印で描かれたフロー図は、処理順と分岐を読み取って `<pre><code class="language-mermaid">` ブロックへ変換する。
* **テキストの欠落防止**: 見出しや注記（`※1` など）は要約せず、原文どおり HTML 要素へ出力する。

さらに `src/api.py` では、中間 PDF 等を受け取って AsciiDoc 生成と `asciidoctor-pdf` による再生成までを一貫実行するエンドポイントを用意しました。

```python
@app.post("/api/convert")
async def convert_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    mode: ConversionMode = Form(default="auto"),
    mock: bool = Form(default=False),
    render_pdf: bool = Form(default=True),
) -> JSONResponse:
    job_id = uuid4().hex
    job_dir = _get_jobs_dir() / job_id
    job_dir.mkdir(parents=True, exist_ok=True)
    input_path = job_dir / Path(file.filename or "document.pdf").name
    input_path.write_bytes(await file.read())

    result = await run_in_threadpool(
        execute_conversion_pipeline,
        input_path,
        job_dir,
        _get_config(),
        THEMES_DIR,
        title=title,
        mode=mode,
        mock=mock,
        render_pdf=render_pdf,
    )
    return JSONResponse(content={
        "job_id": job_id,
        "mode_used": result["mode_used"],
        "adoc_download_url": f"/api/jobs/{job_id}/download/adoc",
        "pdf_download_url": f"/api/jobs/{job_id}/download/pdf" if result["pdf_available"] else None,
        "timings": result["timings"],
    })
```

処理がブロッキングにならないよう変換ジョブはスレッドプールで実行し、`.adoc` と再生成 `_rendered.pdf` をダウンロード URL 経由で取得できる設計です。

なお、コンテナ内には LibreOffice も同梱しており、`.xlsx` を直接投入した場合はサーバー側で中間 PDF に自動変換してから VLM 解析へ進みます。Windows 版 Excel 固有の描画を厳密に保ちたい場合は手元で中間 PDF 化し、手軽さ重視なら `.xlsx` の直接投入も選べます。

### 3. 結合セルを正確に復元するAsciiDoc変換ロジック

`adoc_exporter.py` では、VLMが返したHTML内の `<table>` を行列グリッドで走査し、占有済みセルをトラッキングしながら正確な列数を算出します。そのうえで `colspan` と `rowspan` をAsciiDocのセル指定子へ機械的にマッピングします。

```python
def _build_cell_prefix(colspan: int, rowspan: int, is_header_cell: bool) -> str:
    """AsciiDocセル指定子（例: 2+|, .3+|, 2.3+h|）を組み立てる。"""
    span_part = ""
    if colspan > 1 and rowspan > 1:
        span_part = f"{colspan}.{rowspan}+"
    elif colspan > 1:
        span_part = f"{colspan}+"
    elif rowspan > 1:
        span_part = f".{rowspan}+"

    style_part = "h" if is_header_cell else ""
    return f"{span_part}{style_part}|"
```

2段ヘッダーの場合は各ヘッダーセルへ `h` 指定子（`.2+h|` や `3+h|`）を付与することで、後段の `asciidoctor-pdf` でもヘッダー背景色が意図通りに描画されます。また、`<pre><code class="language-mermaid">` として抽出されたフロー図は `[mermaid]` ブロックへそのまま変換します。

実際に変換される画面項目定義テーブル部分のAsciiDoc出力イメージは以下の通りです。

```asciidoc
[cols="1,1,1,1,1,1,1"]
|===
.2+h| 区分
.2+h| 項目名（画面表示）
.2+h| 物理項目名
3+h| 入力制約
.2+h| 仕様・バリデーション・備考

h| 必須
h| データ型
h| 最大桁数

.3+| ヘッダ部
| 顧客コード
| customer_code
| ○
| 半角英数
| 12
| 顧客マスタ検索モーダルから選択可。 +
未存在コードの場合はエラー E-ORD-001 を表示（※1）。
|===
```

実機で計測した処理時間の内訳を、Docling 単体と vLLM 併用で比較した結果は以下の通りです。

| 対象文書・モード | 前処理（PDF化） | 解析 | AsciiDoc整形 | PDF再生成 | 合計 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| サンプル3シート PDF（`docling_native`） | — | `19.16s` | `0.02s` | — | `19.22s` |
| サンプル3シート `.xlsx`（`vlm` 直接投入） | 約 `0.50s` | `134.345s` | `0.014s` | `3.368s` | `138.229s` |
| 参考：実務相当18ページ画面仕様書 PDF（`vlm`） | — | `1219.824s` | `0.545s` | `3.883s` | `1224.367s` |

全体の 97〜99.6% を VLM 推論が占めており、後段の AsciiDoc 整形と PDF 再生成は18ページ規模でも合計約4.4秒で完了しました。

### 4. SSM 経由での変換実行と成果物ダウンロード

手元 PC から AWS SSM セッションマネージャーで EC2 の `8080` 番ポートをローカルへ転送します。あとは中間 PDF を `curl` で送信し、返却されたダウンロード URL から `.adoc` と再生成 PDF を取得するだけです。

```bash
# 1. SSM ポートフォワード（別ターミナルで維持）
aws ssm start-session \
  --target <EC2_INSTANCE_ID> \
  --document-name AWS-StartPortForwardingSession \
  --parameters '{"portNumber":["8080"],"localPortNumber":["8080"]}'

# 2. 中間PDFをアップロードして変換実行
curl -s -X POST http://localhost:8080/api/convert \
  -F "file=@samples/order_management_design.pdf" \
  -F "mode=vlm" \
  -F "render_pdf=true" | tee response.json

# 3. レスポンスの job_id を使って AsciiDoc と再生成PDFをダウンロード
curl -s -o order_management_design.adoc "http://localhost:8080/api/jobs/<job_id>/download/adoc"
curl -s -o order_management_design_rendered.pdf "http://localhost:8080/api/jobs/<job_id>/download/pdf"
```

コンテナ内の `asciidoctor-pdf` には日本語フォントテーマ（`themes/ja-theme.yml`）を組み込んでいます。そのため API 1回の呼び出しで AsciiDoc ソースと確認用 PDF の両方を取得できます。

Mermaid ブロックの PDF 描画には、`asciidoctor-diagram` と `@mermaid-js/mermaid-cli`（`mmdc`）をコンテナ内へ同梱しました。外部サーバーへ一切送信せず PNG 形式で埋め込むため、閉域環境のまま図解付き PDF を生成できます。

実際に `.xlsx` を直接投入して再生成された画面項目定義（2ページ目、2段ヘッダーは1ページ目末尾に配置）と、業務処理フロー（Mermaid PNG 描画結果）は次の通りです。

![再生成PDFの画面項目定義ページ](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/rendered_pdf_screen_spec.png)

![再生成PDFの処理フローページ](/img/blogs/2026/1221_vllm_docling_excel_to_asciidoc/rendered_pdf_flow.png)

縦結合セルや2段ヘッダーは崩れずに復元でき、方眼紙フロー図も背景色付きの Mermaid として描画されました。ただし、注記における1文字抜け（`リトライ` → `トライ`）や、矢印合流の解釈ゆれ（`在庫あり` と `引当要求` が同時に在庫APIへ入る箇所）も見られます。また、等幅の列指定では物理項目名が途中で折り返されるため、実運用時は列幅比率や改ページ（`<<<`）も調整するとさらに見やすくなります。自動生成を初稿として活用し、テキスト化された AsciiDoc や Mermaid の数行を人がレビューして微調整する運用が現実的です。

---

## 検証して見えた課題と工夫ポイント

### 1. Excel印刷設定と画像解像度（`scale`）のバランス

中間PDFを生成する際、デフォルト設定のままだと幅の広い定義表が2ページ以上に分割されます。その結果、VLM側で列の対応を見失うおそれがあります。Excel側の印刷設定で横幅1ページ収めを指定しておくと、表の分断を防げます。

また、Doclingの `scale=2.0`（約144 DPI）と、vLLM側オプション `max_pixels: 1003520` を組み合わせています。この上限値は `1280×28×28` ピクセル（1ページ最大1,280トークン相当）にあたり、細かい日本語の判読性とトークン節約を両立できます。

### 2. `asciidoctor-pdf` での日本語文字化けと `.ttc` 回避

Ubuntu / WSL2 環境で日本語PDFを生成する際、`fonts-noto-cjk` の `.ttc`（TrueType Collection）ファイルを直接テーマYAMLへ指定すると注意が必要です。内部フォントパーサーでの読み込みに失敗する現象が知られています。

テーマ設定（`themes/ja-theme.yml`）では、単独 `.ttf` ファイルとして配置される `fonts-ipafont-gothic`（`ipagp.ttf` / `ipag.ttf`）を指定しました。これにより、豆腐文字化けを防いで安定したPDF出力を得られる構成にしています。

### 3. Mermaid パースエラーと高密度ページでのタイムアウト対策

実機検証では、運用に直結する2つの課題に遭遇しました。

1. **VLM 出力の Mermaid 構文エラー**: 実機の `Qwen3-VL-32B-Instruct-FP8` が未クォートの丸括弧や生改行を出力し、`mmdc` でエラーとなった。`adoc_exporter.py` にサニタイザを追加し、自動クォート化と `<br>` 変換・山括弧エスケープで吸収した。あわせて SVG の日本語欠落を防ぐため、`mermaid-format=png` で埋め込んでいる。
2. **長大ページでの180秒タイムアウト**: 高密度な18ページ仕様書の平均速度は約 `21.2 tokens/s` だった。`max_tokens=4096` 付近で180秒を超えたため、`VLLM_TIMEOUT=300` と `repetition_penalty=1.05`・`concurrency=2` を設定した。ページ数が多い設計書は、`curl --max-time 1800` で実行すると安定する。

### 4. 処理時間・VRAM 実測値とスポット GPU コスト感

`g6e.xlarge`（NVIDIA L40S 48GB）のスポットインスタンスは、米国リージョン等において1時間あたりおよそ `$0.7〜1.0` 前後で調達できます。実機で `nvidia-smi` と vLLM ログを採取したところ、以下の結果が得られました。

* **VRAM 使用量**: `42,033 MiB / 46,068 MiB`（約 91.2%。`--gpu-memory-utilization 0.92` の設計どおり `VLLM::EngineCore` が常駐）
* **KV キャッシュ使用率・生成速度**: 単一処理時の KV キャッシュは `2.9〜7.6%` で、平均生成スループットは約 `21.2 tokens/s`
* **サンプル3シート（`.xlsx` 直接投入）**: 合計 `138.229s`（約46秒/ページ ≒ 約80ページ/時間、スポット単価換算で約 `$0.03〜0.04`）
* **参考：18ページ画面仕様書 PDF**: 合計 `1224.367s`（約68秒/ページ ≒ 約53ページ/時間、スポット単価換算で約 `$0.24〜0.34`）

1,000ページを同じ密度で一括処理する場合の換算は、およそ **12.5〜19時間・約 `$9〜19`** が目安になります。すべてのページを VLM に渡すのではなく、定型ページは Docling 単体へ任せます。複雑な結合表や方眼紙図解のあるページだけ VLM へ振り分けると、コストと時間をさらに抑えられます。

---

## クラウドOCR API・商用LLM APIとの比較

今回の自前構成以外に、クラウド事業者の文書解析APIや商用マルチモーダルLLMを利用する選択肢もあります。2026年12月時点の目安として、コスト・精度・処理時間の観点で4方式を整理しました。

| 比較項目 | クラウドOCR / Document API | 商用LLM API（軽量帯） | 商用LLM API（標準・上位帯） | 今回の構成（自前AWS Spot GPU） |
| :--- | :--- | :--- | :--- | :--- |
| **代表的なサービス** | Textract / Document AI / Azure DI | Claude Haiku 5.5 / GPT-6 Luna / Gemini 3.5 Flash-Lite | Claude Sonnet 5.5 / GPT-6.2 Sol / Gemini 4 Hydrogen | `g6e.xlarge`（L40S）＋ `Qwen3-VL-32B-Instruct-FP8` |
| **課金体系の目安** | $10〜16.5 / 1,000ページ | 入力 $0.10〜0.30 / 出力 $0.50〜2.50（1M tokens） | 入力 $1.50〜2.00 / 出力 $7.50〜10.00（1M tokens） | 約 $0.7〜1.0 / 時間（Spot単価） |
| **1,000ページ試算** | 約 $10〜16.5 | 約 $1〜4.5（※1） | 約 $14〜20（※1） | 約 $9〜19（※2） |
| **表・図解の精度** | 活字の表座標は正確。図解のコード化は対象外 | 結合セル表や簡易フロー図のMermaid化まで一括対応 | 複雑なネスト表や難解な図解も高い精度で復元 | 結合セル表やフロー図まで32Bモデルで対応（※3） |
| **処理時間・準備** | 立ち上げ不要。1ページ約1〜3秒 | 立ち上げ不要。1ページ数秒 | 立ち上げ不要。1ページ数秒〜十数秒 | 数分の起動待機後、EC2内部通信で安定処理 |
| **データ管理・閉域性** | クラウド管理API（閉域接続に対応） | 外部API（Bedrock / Vertex AI / Azure経由なら閉域可） | 外部API（Bedrock / Vertex AI / Azure経由なら閉域可） | 自社EC2・VPC（SSM閉域）上で推論まで完結 |

※1 1ページあたり入力2,000トークン、出力1,500トークンと仮定した概算値です。  
※2 実測スループット（約53〜80ページ/時間）と Spot 単価 `$0.7〜1.0/h` に基づく換算値です。ページ密度により変動します。  
※3 極めて複雑な手書き図解等では、上位商用モデルに一歩譲る場面があります。

### 従来のAI-OCRとの違い

DX SuiteやAmazon Textract、Document AIといった一般的なAI-OCRは、請求書や申請書から文字と座標を読み取ります。抽出した値はCSV・JSON形式で出力され、業務システムやRPAへの連携に向いています。

一方、今回の構成は非定型の設計書向けです。VLMがページ全体の視覚情報から構造を読み解き、AsciiDocとMermaidへ変換します。単なる文字起こしではなく、Git管理や開発支援LLMへのコンテキスト投入に適したテキスト正本を作ることが目的です。

| 比較軸 | 一般的なAI-OCR | 今回の構成（VLM × Docling × AsciiDoc） |
| :--- | :--- | :--- |
| **主な目的** | 帳票から指定項目を正確に抜き出す | 設計書全体を構造化テキスト正本へ移行する |
| **出力形式** | CSV / JSON / キーバリュー形式 | AsciiDoc（結合表・見出し）＋ Mermaid 図解 |
| **図解・フロー図** | 基本的に対象外（図中文字の断片のみ取得） | 矢印や分岐の文脈を読み取りコード化 |
| **事前テンプレート** | 帳票様式ごとの座標定義が必要な場合が多い | 事前定義なしで多様なレイアウトに対応 |
| **正確性の特性** | 座標ベースでハルシネーションが起きにくい。手書きやチェック欄にも強い | 文脈補完に強いが、軽微な文字抜けや矢印解釈のゆれを人手レビューで補う前提 |
| **処理速度・運用** | 高速（1〜3秒/ページ）。定常バッチやRPA連携向き | 1ページ約46〜68秒（32B-FP8実測）。移行・棚卸しの一括処理向き |

請求書や領収書のように1文字の誤りも許されない定型項目抽出には、従来のAI-OCRが適しています。対して、Excel方眼紙や図解を含む設計書をテキスト正本へ移行する用途では、今回のVLM構成が有効です。実務上、厳密な項目抽出をAI-OCRに任せ、図解の解釈や文書整理はVLMで補う併用も現実的です。

### 使い分けの目安

以上の比較から、用途に応じた選定基準は次の通りです。

* **定型帳票や表データの座標抽出**: Textract / Document AI / Azure DI といったクラウドOCR APIが適している。起動待ちがなく高速で、構造化JSONも安定して得られる。
* **マネージド環境で手軽さとコスパを重視**: Bedrock や Vertex AI、Azure OpenAI 経由で軽量帯モデルを使う構成が有力である。閉域接続と学習利用なしを満たしつつ、インフラ管理なしで安価に完結する。
* **自社管理インスタンスでの完結やモデル自由度を優先**: 今回の自前 AWS Spot GPU 構成が活きる。共有マネージド API を使えない要件でも自社 EC2 内で完結でき、時間課金で反復検証も行いやすい。

---

## おわりに

今回は、まず Docling 単体での解析限界を確かめたうえで、AWS上の自前vLLM基盤（`Qwen/Qwen3-VL-32B-Instruct-FP8`）と連携させる仕組みを組み立てました。

Excelファイルを直接テキスト抽出せず、一度PDFとして視覚的に固定したうえでVLMへ渡します。さらにHTMLを媒介とし、決定論的にAsciiDocへ変換する構成は、結合セルや方眼紙図解を含む日本語設計書へ適用できます。設計書をバージョン管理しやすいテキスト正本へ移行しておけば、レビュー用PDFの再生成と開発支援LLMへのコンテキスト投入を同じソースから両立できます。

これまでに構築してきた「使いたいときだけ起動するエフェメラルな自前GPU基盤」の活用例として、日々のドキュメント整理のヒントになれば幸いです。
