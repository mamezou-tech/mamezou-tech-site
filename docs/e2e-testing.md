# 自動テスト（Playwright）の手順書

サイトの主要な画面と機能を、Playwright で自動テストする手順。テスト一式は `e2e/` にある。
仕様と設計の経緯は `specs/001-playwright-test-env/` を参照。

## 何を確かめているか

| ファイル | 確かめること |
|----------|--------------|
| `e2e/tests/pages.spec.ts` | トップ、記事一覧（`/blogs/`、`/articles/`）、タグページ、記事詳細（日本語・英語・中国語・翻訳がない記事）が表示される |
| `e2e/tests/lang-switch.spec.ts` | 記事詳細の言語切り替えで、ほかの言語の同じ記事へ移動できる |
| `e2e/tests/navigation.spec.ts` | ナビゲーションのメニューにサイト内リンクがあり、その先が表示される。テスト対象ではない本番のサイト（`developer.mamezou-tech.com`）を指すリンクがあれば失敗にする |
| `e2e/tests/feed.spec.ts` | RSS フィード（`/feed/feed.xml`）が転送されずに返り、XML として読め、記事がある。公開済みのサイトでは `/feed/` も確かめる |

すべてのテストは、パソコン（`desktop`、1280×800）とスマートフォン（`mobile`、Pixel 7）の2つの画面幅で、Chromium で実行する。

さらに、共通フィクスチャ（`e2e/fixtures/test.ts`）が、どのテストにも次の確認を自動で当てる。

- ページの応答が 200 であること（転送を経た最終の応答。同じテストで同じページを開き直したときの 304 も正常とする）
- 処理されない JavaScript のエラーが起きないこと
- サイト内の CSS・スクリプト・画像・フォントの読み込みが失敗しないこと（fetch・xhr は対象外）
- テスト対象以外のサイトへページ移動しないこと

テスト中は、テスト対象のサイト以外への通信（SNS の埋め込み、CDN、アクセス解析など）をすべて遮断する。
ポップアップの最初の通信も止め、Service Worker は使えなくしている。テスト対象の外へのページ移動（転送やポップアップを含む）は失敗にする。

**限界**: サイト内の URL がテスト対象の外へ転送するとき、その転送先への1回の通信は止められない（Playwright の仕様で、
転送先は通信を止める仕組み（route）を通らない）。ページの転送ならテストは必ず失敗するので、外部の状態で結果が変わることはない。
画像などの資源の転送は、失敗にもならない。
外部サービスの状態によって結果が変わらないようにするため。

## 準備（初回だけ）

1. Deno 2.x と Node.js 22 以上を用意する
2. `e2e/` で依存をインストールし、Chromium を準備する

   ```sh
   cd e2e
   npm ci
   npx playwright install chromium
   cd ..
   ```

## 実行する

| コマンド | すること |
|----------|----------|
| `deno task e2e` | サイトをビルドしてから、テストを実行する |
| `deno task e2e:test` | ビルドせず、今の `public/` に対してテストだけを実行する（`public/` がなければ案内を出して止まる） |

追加の引数は、そのまま Playwright に渡る（`--` は不要）。

```sh
deno task e2e:test tests/feed.spec.ts     # 1つのファイルだけ
deno task e2e:test --project=mobile       # スマートフォンの幅だけ
deno task e2e:test --ui                   # 画面でテストを選んで実行・観察する
deno task e2e:test -g "言語切り替え"        # 名前で絞り込む
```

手元では `public/` を `http://127.0.0.1:4173` で配信してテストする。ポートが使われているときは、理由を示して止まる。
別のポートを使うときは `E2E_PORT` を指定する。

### 公開済みのサイトに対して実行する

`BASE_URL` を指定すると、ビルドもサーバーの起動もせずに、そのサイトに対してテストを実行する。
プレビュー環境（Netlify）の確認に使う。`/feed/` のテスト（Netlify のリライト）は、このときだけ実行される。

```sh
# macOS・Linux・WSL
BASE_URL=https://developer.mamezou-tech.com deno task e2e:test
```

```powershell
# Windows（PowerShell）
$env:BASE_URL="https://developer.mamezou-tech.com"; deno task e2e:test
```

## テストを追加する

1. `e2e/tests/` に `<名前>.spec.ts` を作る（既存のファイルに足してもよい）
2. `@playwright/test` ではなく、共通フィクスチャから `test` と `expect` を読み込む。共通の確認が自動で当たる
3. ページは `gotoOk(page, パス)` で開く（応答が 200（または 304）であることも確かめる）
4. 中身の確認には、用意してある関数か Playwright の `expect` を使う

```ts
import { expectHeading, gotoOk, test } from "../fixtures/test.ts";

test("イベントのページが表示される", async ({ page }) => {
  await gotoOk(page, "/events/");
  await expectHeading(page);   // 見出し（h1）が表示されている
});
```

| 関数 | 確かめること |
|------|--------------|
| `gotoOk(page, path)` | ページを開き、最終の応答が 200（または 304） |
| `expectHeading(page)` | 見出し（`h1`）が表示されている |
| `expectPostList(page)` | 記事の一覧（`.post-list__item`）が1件以上ある |
| `expectArticle(page)` | 記事の見出しと本文（`.post__content`）が表示されている |

**書くときの注意**

- 新着記事の題名・並び順・ランキングなど、日々変わる内容で判定しない（記事が増えても結果が変わらないように）
- 特定の記事を使うときは、`e2e/data/fixed-pages.ts` に定義してから使う
- 追加したら `deno task e2e:test` で両方の画面幅で成功することを確かめ、PR の自動実行でも成功することを確かめる

## 失敗を調べる

1. **画面の出力**: 失敗したテストごとに、対象のページ、期待した内容と実際の内容が表示される。
   「ページ表示の基準を満たさない問題が見つかりました」は、共通フィクスチャが記録した問題（応答の 404、JavaScript のエラーなど）の一覧
2. **スクリーンショットと操作の記録（トレース）**: 失敗したテストだけ `e2e/test-results/` に残る。
   トレースは `cd e2e && npx playwright show-trace test-results/<テスト名>/trace.zip` で開くと、操作ごとの画面・通信・コンソールを見られる
3. **HTML レポート**: `cd e2e && npx playwright show-report` で、結果の一覧と記録をブラウザで見られる

### PR の自動実行（GitHub Actions）で失敗したとき

- PR のチェック `e2e` の「Details」からジョブを開く。ジョブの要約（Summary）に、成功・失敗・不安定の件数と、失敗したテストの名前が出る
- 同じ画面の「Artifacts」から `playwright-report`（HTML レポート）と `test-results`（スクリーンショット・トレース）をダウンロードできる。保存は 14 日間
- 「テストを実行していません」と出たときは、ビルドや依存のインストールで失敗している。ジョブのログを確認する

### 不安定なテスト

自動実行では、失敗したテストを1回だけやり直す。やり直しで成功したテストは「不安定（flaky）」として要約に出る。
実行全体は成功として扱われマージは止まらないが、そのまま放置しない。1回目の失敗の記録が `test-results` に残っているので、原因を調べて直す。

## 固定ページの差し替え

テストで使う特定のページは `e2e/data/fixed-pages.ts` にまとめてある。ページが削除・変更されてテストが失敗したら、次の条件で選び直す。

| 項目 | 条件 | 探し方の例 |
|------|------|------------|
| `tag` | 記事が多く（ページが2ページ以上）、今後も残る見込みのタグ | `public/tags/<タグ>/2/` があるタグ |
| `translatedArticle` | 日本語・英語・中国語のすべてがあり、互いの言語切り替えが表示される記事 | 日本語版の HTML に `lang-switch__link-en` と `lang-switch__link-zh` の両方がある記事 |
| `untranslatedArticle` | 英語版・中国語版がない記事 | `public/en/` と `public/zh-CN/` に同じパスがない記事 |

探し方の例（ビルド後に実行）:

```sh
# 3言語がそろった記事
grep -l "lang-switch__link-en" -r public/blogs --include=index.html | xargs grep -l "lang-switch__link-zh" | head
```

選び直したら、`deno task e2e:test` で成功することを確かめる。

## 外部ライブラリのスタブ

外部への通信を遮断すると、CDN から読み込む外部ライブラリが読み込まれない。ページ内のスクリプトがそれを呼ぶと
「定義されていない」エラーになるため、`e2e/fixtures/test.ts` の `externalLibraryStubs` で、何もしない代わり（スタブ）を定義している。

今のスタブ: `algoliasearchNetlify`（Algolia の検索）、`ClipboardJS`（コードのコピー）

デザイン刷新などで外部ライブラリが変わり、`ReferenceError: xxx is not defined` のような JavaScript のエラーで失敗するようになったら、
そのライブラリが外部の CDN から読み込まれていることを確かめてから、`externalLibraryStubs` に足す。
使われなくなったライブラリのスタブは消す。サイト自体のスクリプトのエラーは、スタブで隠さずに直す。

## 必須チェックの運用

PR の自動実行（`e2e`）は、最初は結果を表示するだけで、マージは止めない。安定していることを確かめてから、
マージを止める必須チェックにする（spec の FR-006・SC-007）。

### 様子見の終わりを確かめる

次のすべてを満たしたら、様子見を終える。

1. 自動実行を導入してから 2 週間が過ぎた
2. 対象のブランチ（PR の向き先）ごとに、`e2e` の実行が 5 回以上ある
   （リポジトリの Actions → ワークフロー「e2e」の実行履歴で、PR の向き先ごとに数える）
3. その間に、誤検知（変更に問題がないのに失敗したこと）が 0 件
4. その間に、不安定なテスト（各実行のジョブの要約の「不安定」の件数）が 0 件

誤検知や不安定なテストが出たら、原因を直してから、改めて 1 から数える。

### 必須チェックにする（管理者の作業）

1. リポジトリの Settings → Rules → Rulesets（またはBranches のブランチ保護ルール）を開く
2. 対象のブランチに「Require status checks to pass」を設定し、ステータスチェックに `e2e` を加える

**順番に注意**

- `feature/renew-desgin-2026`: 様子見が終われば必須にしてよい
- `main`: まだ必須にしない。既存のワークフロー（翻訳記事・豆香のコラム・週間ランキング）が作る PR は、標準のトークン
  （`GITHUB_TOKEN`）で作られる。GitHub の仕様で、この PR の `e2e` は「承認待ち」の状態で作られ、書き込み権限のある人が
  PR の画面で「Approve workflows to run」を押すまで動かない（[公式ドキュメント](https://docs.github.com/en/actions/concepts/security/github_token)）。
  今のまま必須にすると、自動の PR のたびに手で承認しないとマージできなくなるため、PR を作るときのトークンを
  GitHub App などに替える作業（別の機能）が終わってから必須にする
