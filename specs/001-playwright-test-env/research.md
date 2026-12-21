# Research: Playwright による自動テスト環境の構築

**Feature**: `001-playwright-test-env` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

plan を作る前に、現行サイトとリポジトリを調べて決めたことをまとめる。
「確認した事実」は、2026-12-21 に手元でビルド・調査して確かめた内容。

## R1. テストを動かすランタイム（Node.js か Deno か）

- **Decision**: Playwright のテスト（`@playwright/test`）は Node.js で動かす。依存はリポジトリ直下ではなく
  `e2e/` に専用の `package.json` と `package-lock.json` を置いて管理する
- **Rationale**:
  - Playwright が公式に対応しているのは Node.js で、テストランナーは Node.js のワーカープロセスを前提にしている。
    Deno の npm 互換で動かす方法は公式の対応外で、不具合が出たときに調べる手がかりが少ない
  - 確認した事実: リポジトリ直下に `package.json` はない。直下に置くと、Deno 2 が `package.json` を読んで
    依存の解決方法が変わるおそれがあり、Netlify もビルドの前に `npm install` を行うようになる。
    `e2e/` に閉じ込めれば、既存のビルド・デプロイ・`deno fmt` に影響しない（FR-014）
  - 確認した事実: `netlify.toml` はすでに `NODE_VERSION="22"` を指定しており、GitHub Actions のランナーにも
    Node.js がある。新しく覚えるものは Playwright だけで済む
- **Alternatives considered**:
  - Deno で `npm:@playwright/test` を動かす: ランタイムを増やさずに済むが、公式の対応外。見送り
  - Playwright のライブラリだけ（`npm:playwright`）を Deno から使い、テストは `deno test` で書く:
    リトライ・不安定なテストの検出・HTML レポート・トレースなど、FR-004・FR-018 に必要な機能を自分で作ることになる。見送り
- **constitution との関係**: 原則IIIの「依存を増やすときは理由を書く」に当たる。plan の Complexity Tracking に記録する

## R2. テスト中にサイトを配信する方法

- **Decision**: ビルド結果の `public/` を、Deno 標準ライブラリの静的ファイルサーバー
  （`jsr:@std/http@1.1.4/file-server`。版を固定する）で `127.0.0.1` の専用ポート（既定 4173）から配信する。
  Playwright の `webServer` 設定でテストの開始時に起動し、終了時に止める
- **Rationale**:
  - 本番と同じく、ビルド済みの静的ファイルをそのまま配信できる（FR-002）。`deno task serve` は
    ファイルの監視と再ビルドを行うため、テストには向かない
  - Deno はビルドのためにすでに必要なので、追加の依存にならない。`--no-lock` を付けて `deno.lock` を変えない。
    その代わりに URL で版を固定し、更新で突然テストが壊れないようにする（plan の agy レビュー1回目 #2）
  - テストが失敗・中断しても Playwright がサーバーを止める（Edge Cases: サーバーを残さない）
  - ポートが使われているときは、既存のサーバーを使い回さず（`reuseExistingServer: false`）、
    Playwright がポートの重複を理由として示して止まる。ポートは環境変数 `E2E_PORT` で変えられる
- **Alternatives considered**:
  - `deno task serve`（Lume の開発サーバー）: 再ビルドが走り遅い。開発中のサーバーとポート 8080 で衝突する。見送り
  - npm の静的サーバー（`serve`、`http-server`）: Node.js 側の依存が増える。見送り
  - Netlify CLI（`netlify dev`）: `/feed/` の転送も再現できるが、重く、ログインなどの準備が要る。見送り

## R3. ビルドにかかる時間

- **Decision**: CI の時間の上限（FR-018）はジョブ全体で 20 分（SC-002）とする。分割や並列化は行わない
- **Rationale**: 確認した事実: 手元（Apple Silicon）で `deno task build` は 28 秒で終わり、
  約 2,500 ページを出力した。CI のランナーで数倍かかっても数分で、ブラウザの準備とテストを合わせても
  20 分に十分収まる見込み
- **Alternatives considered**: ビルド結果のキャッシュや、ビルドとテストのジョブ分割。現時点では不要（YAGNI）

## R4. 現行サイトの多言語の構成

- **Decision**: テストの対象ページを、現行サイトに実在するものに合わせる（下の「spec との食い違い」を参照）
- **確認した事実**:
  - 英語・中国語（簡体字）のページは記事詳細だけ（`/en/...`、`/zh-CN/...`）。トップ・記事一覧・タグページは
    日本語版しかない（`src/en/`、`src/zh-CN/` には `posts/` しかない）
  - 記事一覧には `/blogs/`（ブログ）と `/articles/`（全ての記事）がある。タグページは `/tags/<タグ名>/`
  - 翻訳記事のナビゲーションは、表示名が英語になるだけで、リンク先は日本語版と同じページ
  - 言語切り替えは、翻訳がある記事にだけ表示される（翻訳がない記事では何も出ない）
  - 英語版 438 ページのうち 1 ページ（`/en/blogs/2024/12/02/RLogin_introduction/`）だけ、言語切り替えが出ない。
    英語版の原稿の置き場所（`src/en/posts/blogs/1202_RLogin_introduction.md`）が日本語版
    （`src/posts/blogs/2024/1202_RLogin_introduction.md`）と対応していないため。既存の不具合で、この機能では直さない
- **spec との食い違い**: FR-008 は「トップ、記事一覧、記事詳細、タグページが3言語でそれぞれ表示されること」を
  求めているが、現行サイトにはトップ・記事一覧・タグページの英語版・中国語版がない。
  ユーザーの了承を得て、spec を「トップ・記事一覧・タグページは日本語版、記事詳細は3言語」に直した（plan.md の「spec との食い違いと対応」）

## R5. テストに固定で使う記事

- **Decision**:
  - 3言語の翻訳がそろった記事: `/blogs/2025/03/27/scrum-books/`（英語版 `/en/...`、中国語版 `/zh-CN/...`）
  - 翻訳がない記事: `/blogs/2022/03/03/pss-psa/`
  - タグページ: `/tags/aws/`（確認した事実: 11ページあり、今後も記事が増える見込み）
  - 固定のページは `e2e/data/fixed-pages.ts` の1か所にまとめ、変更の手順を手順書に書く（FR-013）
- **Rationale**: 確認した事実: 日本語版の記事のうち 249 本が英語・中国語の両方の言語切り替えを持つ。
  上の記事は3言語の切り替えがすべて正しく出ることを、ビルド結果の HTML で確かめた
- **Alternatives considered**: テストのたびに条件に合う記事を探す。結果が記事の追加で変わりうる（FR-012）ため見送り

## R6. 外部への通信の遮断と、それによる JavaScript のエラー

- **Decision**:
  - テスト対象のサイト（`baseURL`）以外への通信は、すべて Playwright のルーティングで遮断する（FR-012）
  - 遮断によって読み込まれなくなる外部ライブラリのうち、ページ内のスクリプトから呼ばれるもの
    （確認した事実: Algolia 検索の `algoliasearchNetlify`、コピー機能の `ClipboardJS`）は、
    ページの読み込み前に何もしない代わりの関数（スタブ）を定義して、エラーにならないようにする
  - スタブは共通のフィクスチャ（`e2e/fixtures/test.ts`）の1か所にまとめる
- **Rationale**:
  - 確認した事実: トップ・一覧・記事・タグの各ページは、jsDelivr・unpkg・Google Fonts・iconify・
    Facebook・Twitter などの外部の資源を読み込む。遮断しないと、外部サービスの状態で結果が変わる
  - 遮断だけだと、`algoliasearchNetlify(...)` などの呼び出しが「定義されていない」エラーになり、
    FR-008 の「処理されない JavaScript のエラーが起きない」を満たせない
- **Alternatives considered**:
  - CDN（jsDelivr・unpkg）だけ通信を許す: 実際の動作に近いが、外部の状態に結果が左右される（FR-012 に反する）。見送り
  - 外部ライブラリが原因のエラーだけを無視する: エラーの出どころを確実に見分けられない（呼び出しはサイト内のインラインスクリプト）。見送り
- **注意**: デザイン刷新で外部ライブラリが変わったら、スタブも合わせて直す。手順書に書く

## R7. 「表示される」の判定方法（FR-008）

- **Decision**: 共通のフィクスチャで、各テストの間に次を記録し、テストの終わりに1件でもあれば失敗にする
  - 主要な文書の、転送を経た最終の応答が 200 以外
  - ページで処理されない JavaScript のエラー（`pageerror`）
  - サイト内（`baseURL` と同じオリジン）の stylesheet・script・image・font の応答が 400 以上、または読み込みの失敗。
    fetch・xhr は対象外とする（確認した事実: 記事ページは `div.og-preview` があると Netlify Edge Function の
    `/api/og/preview` を fetch する。手元の静的サーバーでは 404 になり、誤検知になる）
  - テスト対象以外のサイトへのページ移動（FR-019。遮断したリクエストのうちページ移動のもの）
  見出しと本文（一覧ページでは記事の一覧）の表示は、各テストでページの種類ごとに確かめる
- **Rationale**: すべてのテストで同じ基準を自動で当てられ、テストを書く人が確認を忘れない
- **Alternatives considered**: 各テストで個別に確かめる。書き忘れが起きる。見送り

## R8. 画面幅

- **Decision**: Playwright のプロジェクトを2つ用意する
  - `desktop`: Chromium、1280×800
  - `mobile`: Chromium、Playwright の端末設定 `Pixel 7`（412×915、タッチ操作、スマートフォンの User-Agent）
- **Rationale**: FR-011、FR-015（Chromium 系のみ）。`Pixel 7` は Chromium で動く端末設定のため、
  WebKit を追加せずにスマートフォンの表示を確かめられる。確認した事実: スマートフォンの幅では
  ナビゲーションがメニューボタン（`#menu-toggle`）の中に入るため、テストではメニューを開いてから確かめる

## R9. 自動実行（GitHub Actions）の構成

- **Decision**:
  - 新しいワークフロー `.github/workflows/e2e.yml` を追加する。既存のワークフローは変えない（FR-014）
  - きっかけ: `main` と `feature/renew-desgin-2026` に向けたプルリクエスト（作成・更新）。パスによる絞り込みはしない（FR-005）。
    手動実行（`workflow_dispatch`）は作らない（tasks の agy レビュー1回目 #3: 既定のブランチ `main` にワークフローがないと
    実行できず、この機能が `main` に入るのは刷新の本番リリースのとき。公開済みのサイトへの実行は手元で `BASE_URL` を付けて行う）
  - 手順: チェックアウト → Deno（v2.x）と Node.js（22）の準備 → `e2e/` の依存のインストール →
    Chromium の準備 → `deno task build` → テスト → 結果の保存 → 結果の要約
  - ジョブの時間の上限は 20 分。超えたら失敗（FR-018、SC-002）
  - 同じプルリクエストで新しいコミットが来たら、古い実行は取り消す
  - リトライは CI だけ 1 回（`retries: 1`）。手元では 0 回
  - 結果: HTML レポートとテスト結果（スクリーンショット・トレース）をアーティファクトとして 14 日間保存する（FR-007）。
    成功・失敗・不安定の件数は、JSON レポートから集計してジョブの要約（Job Summary）に出す（FR-018）
  - 必須チェックに指定する名前は、ジョブ名 `e2e` とする
  - `concurrency` のグループ: PR 番号ごと（新しいコミットで古い実行を取り消す）
  - ビルドや依存のインストールで失敗してレポートがないときは、要約に「テストを実行していない」と出す。
    アーティファクトのアップロードは、ファイルがないときは何もしない（`if-no-files-found: ignore`）
- **Rationale**: 既存のワークフローと同じ `denoland/setup-deno@v2` を使う。Playwright は不安定なテスト（flaky）を
  標準で判定するので、件数を要約に出せば FR-018 の「不安定と示す」を満たせる
- **既存のワークフローが作る PR との関係**（plan の agy レビュー1回目 #1）:
  - 確認した事実: `generate-gpt-column.yml`・`generate-weekly-ranking.yml`・`translate-articles.yml` は
    `peter-evans/create-pull-request` を標準のトークンで使い、作成者 `github-actions` の PR を `main` に出している
    （直近では #2797〜#2802）。GitHub の仕様で、標準のトークンで作られた PR の `pull_request` のワークフローは「承認待ち」の状態で作られ、
    書き込み権限のある人が「Approve workflows to run」を押すまで動かない（PR の豆香のレビューで指摘を受け、
    公式ドキュメント https://docs.github.com/en/actions/concepts/security/github_token で確かめて訂正）
  - そのため `main` の必須チェックは、これらのワークフローの PR を作るトークンを GitHub App などに替える別の機能が
    終わってから有効にする（spec FR-006、Assumptions）。今のまま必須にすると、自動の PR のたびに手で承認する必要があるため。この機能では既存のワークフローを変えない（FR-014）
- **Alternatives considered**: Netlify のプレビューのデプロイを待ってテストする。FR-017 の手元での `BASE_URL` 指定の実行で足り、
  待ち合わせの仕組みが要るため見送り

## R10. 記録の残し方（FR-004）

- **Decision**: `screenshot: 'only-on-failure'`、`trace: 'retain-on-failure'`。リトライした場合も、失敗した回の記録は残る
- **Rationale**: 成功したテストの記録は残さなくてよい（FR-004）。保存量と実行時間を抑えられる

## R11. URL を指定した実行と `/feed/` の転送（FR-017、agy レビュー 3回目 #2）

- **Decision**:
  - 環境変数 `BASE_URL` を指定すると、サーバーを起動せず、そのURLに対してテストを実行する
  - `/feed/` の確認は、`BASE_URL` を指定したときだけ常に行う。手元のビルド結果に対しては行わない
  - 確認した事実: `netlify.toml` では `from = "/feed/"`、`to = "/feed/feed.xml"`、`status = 200` で、URL を変えずに
    中身を返すリライトになっている（転送ではない）。そのため「`/feed/` が 200 で、`/feed/feed.xml` と同じ XML
    （記事1件以上）を返す」ことを確かめる
  - `BASE_URL` の末尾の `/` は取り除いて扱う
- **Rationale**: このサイトの公開環境（本番・プレビュー）はすべて Netlify 上にあるため、URL を指定した実行では
  常に転送を確かめてよい。オプションで切り替える仕組みは作らない（YAGNI）

## R12. コマンドの入り口

- **Decision**: `deno.json` にタスクを2つ追加する
  - `deno task e2e`: `deno task build` のあと、テストを実行する（FR-001 の1つのコマンド）
  - `deno task e2e:test`: ビルドせずにテストだけを実行する。`BASE_URL` を付ければ公開済みのサイトに実行する
  どちらも、追加の引数は Playwright にそのまま渡す（例: `deno task e2e:test tests/feed.spec.ts`、`deno task e2e:test --ui`）。
  確認した事実: `deno task` は追加の引数をタスクのコマンドの最後に付けるため、`deno task e2e` でもビルドではなく
  最後の `npx playwright test` に渡る。`--` は不要
- 環境変数の書き方はシェルによって違う。手順書には macOS・Linux（`BASE_URL=... deno task e2e:test`）と、
  Windows の PowerShell（`$env:BASE_URL="..."; deno task e2e:test`）の両方を書く
- **Rationale**: 開発者は普段から `deno task` を使っている。`deno.json` の `tasks` に追加するだけで、ビルドの設定は変えない
- **注意**: 確認した事実: `netlify.toml` の `ignore` は `deno.json` の変更を検知するため、この変更を含む PR では
  Netlify のビルドが1回走る。ビルドの結果は変わらない

## R13. lint について

- **Decision**: この機能では lint を扱わない（spec の Assumptions、constitution v1.2.0 原則V）
- **確認した事実**: `deno task lint` は記事の文章チェック（textlint）。`deno lint` は今のコードで 70 件の指摘がある
