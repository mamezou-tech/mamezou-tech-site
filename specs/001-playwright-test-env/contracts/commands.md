# Contract: テストを実行するコマンド

開発者が使うコマンドの約束。実装はこの約束を守る。

## `deno task e2e [Playwright の引数...]`

ビルドからテストまでを1つのコマンドで行う（FR-001）。

| 項目 | 約束 |
|------|------|
| 手順 | `deno task build` → `public/` を配信 → テストを実行 → 配信を止める |
| 引数 | `deno task e2e` のあとの引数は、ビルドではなく Playwright だけにそのまま渡す。`--` は不要（例: `deno task e2e tests/feed.spec.ts`、`deno task e2e --ui`） |
| 終了コード | ビルドの失敗: 0 以外（テストは実行しない）。テストがすべて成功（不安定を含む）: 0。1件でも失敗: 0 以外 |
| 出力 | 成功・失敗・不安定の件数。失敗したテストごとの対象ページ・期待した内容・実際の内容 |
| 記録 | 失敗したテストのスクリーンショットとトレースを `e2e/test-results/` に、HTML レポートを `e2e/playwright-report/` に出す |
| 時間 | 準備を終えた PC で 15 分以内（SC-001） |

## `deno task e2e:test [Playwright の引数...]`

ビルドをせず、テストだけを実行する（FR-001、FR-017）。

| 項目 | 約束 |
|------|------|
| 対象 | `BASE_URL` がないとき: 既存の `public/` を配信して実行する。`public/` がなければ、理由を示して失敗する |
| | `BASE_URL` があるとき: 配信を起動せず、指定した URL に対して実行する。`/feed/` の転送のテストも実行する |
| 終了コード・出力・記録 | `deno task e2e` と同じ |
| 時間 | ビルド済みのサイトに対して 5 分以内（SC-001） |

## 環境変数

| 名前 | 既定 | 意味 |
|------|------|------|
| `BASE_URL` | なし | 公開済みのサイトの URL（例: `https://developer.mamezou-tech.com`）。指定するとサーバーを起動しない。末尾の `/` はあってもなくてもよい |
| `E2E_PORT` | `4173` | 手元で `public/` を配信するポート。使われているときは、理由を示して止まる |
| `CI` | なし | GitHub Actions が設定する。リトライ 1 回、CI 向けのレポートになる |

## 環境変数の書き方

- macOS・Linux・WSL: `BASE_URL=https://developer.mamezou-tech.com deno task e2e:test`
- Windows（PowerShell）: `$env:BASE_URL="https://developer.mamezou-tech.com"; deno task e2e:test`

## 前提

- Deno 2.x、Node.js 22 以上
- 初回だけ: `e2e/` で依存をインストールし、Chromium を準備する（手順は `quickstart.md`、`docs/e2e-testing.md`）
