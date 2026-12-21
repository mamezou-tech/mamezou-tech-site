# agy レビュー: plan の後

- 対象: `plan.md`、`research.md`、`data-model.md`、`quickstart.md`、`contracts/commands.md`、`contracts/ci-workflow.md`（参考に `spec.md`）

## 1回目（2026-12-21）

- 対象の版: FR-008 などの修正（トップ・一覧・タグは日本語版）を spec に反映した版
- 実行方法: 手順書のとおり `agy --mode plan -p` で実行した。ただし zsh では `for f in $TARGETS` が単語に分かれず、
  レビュー対象の本文がプロンプトに入らなかった。agy はリポジトリのファイルを自分で読んでレビューした（ファイルの変更はなし）

### agy の指摘（原文）

`specs/001-playwright-test-env/` 配下の plan 成果物6ファイルを、spec・constitution（v1.2.0）・CLAUDE.md およびリポジトリの現行設定と照合してレビューしました。ファイルの変更は行っていません。

---

#### 指摘 1
- **重要度**: 高
- **該当箇所**: [ci-workflow.md](../../../specs/001-playwright-test-env/contracts/ci-workflow.md)（きっかけ・変えないもの）、[research.md](../../../specs/001-playwright-test-env/research.md)（R9）、[plan.md](../../../specs/001-playwright-test-env/plan.md)
- **問題**: 既存の3つのワークフロー（[generate-gpt-column.yml](../../../.github/workflows/generate-gpt-column.yml)、[generate-weekly-ranking.yml](../../../.github/workflows/generate-weekly-ranking.yml)、[translate-articles.yml](../../../.github/workflows/translate-articles.yml)）は、いずれも `peter-evans/create-pull-request` を `token` 未指定（デフォルトの `GITHUB_TOKEN`）で実行して `main` 向け PR を作成している。GitHub Actions の仕様上、デフォルトの `GITHUB_TOKEN` で作成・更新された PR では `on: pull_request` のワークフロー（`e2e.yml`）が起動しない。そのため、FR-006 に従い `main` に `e2e` を必須チェックとして有効化すると、これら毎日・毎週の自動生成 PR が `e2e` 実行待ちのままマージできなくなる。
- **提案**:
  - この影響範囲を `plan.md`・`research.md`（R9）・`contracts/ci-workflow.md` に明記する。
  - FR-014 により本機能では既存ワークフローを変更しないため、必須チェックを有効化する前の対処方針（別機能で既存ワークフローに PAT または GitHub App トークンを導入する、あるいはボット PR のマージ運用手順を決めて `docs/e2e-testing.md` に残す）を計画に盛り込む。

---

#### 指摘 2
- **重要度**: 中
- **該当箇所**: [plan.md](../../../specs/001-playwright-test-env/plan.md)（Primary Dependencies）、[research.md](../../../specs/001-playwright-test-env/research.md)（R2）
- **問題**: `jsr:@std/http/file-server` を `--no-lock` かつバージョン指定なしで実行する設計になっている。`@playwright/test` は `package-lock.json` で固定している一方で、配信サーバー側が未固定だと、JSR 側の更新や破壊的変更で突然テスト環境が壊れるおそれがあり、再現性・安定性（SC-005）を損なう。
- **提案**: `jsr:@std/http@<具体的なバージョン>/file-server` のようにバージョンを明示して固定する（`--no-lock` は維持して既存の `deno.lock` に影響させない）。

---

#### 指摘 3
- **重要度**: 中
- **該当箇所**: [commands.md](../../../specs/001-playwright-test-env/contracts/commands.md)、[quickstart.md](../../../specs/001-playwright-test-env/quickstart.md)（確認5）、[plan.md](../../../specs/001-playwright-test-env/plan.md)（Target Platform）
- **問題**:
  1. `contracts/commands.md` の見出しは `deno task e2e [Playwright の引数...]` だが、表中の例は `-- tests/feed.spec.ts`、`-- --ui` となっており、`--` が必要なのか不要なのかが曖昧。また、`deno task e2e` はビルドの後にテストを呼ぶため、`deno.json` の書き方によっては追加引数がビルド側へ渡ってしまうリスクがある。
  2. `plan.md` の Target Platform に Windows を含めているが、`quickstart.md` の `BASE_URL=https://developer.mamezou-tech.com deno task e2e:test` は POSIX シェル構文であり、Windows（PowerShell / cmd）ではそのまま動作しない。
- **提案**:
  - `contracts/commands.md` で開発者が実行する正確な引数形式（`--` の要否）を確定し、`deno task e2e` で引数がビルドではなく Playwright 側だけに渡ることを約束に含める。
  - Windows を対象に含める場合は PowerShell 等での環境変数指定手順も `quickstart.md` / `docs/e2e-testing.md` に書く方針を明記する（あるいは対象を macOS / Linux / WSL に限定する）。

---

#### 指摘 4
- **重要度**: 中
- **該当箇所**: [ci-workflow.md](../../../specs/001-playwright-test-env/contracts/ci-workflow.md)、[research.md](../../../specs/001-playwright-test-env/research.md)（R9）
- **問題**:
  1. `contracts/ci-workflow.md` の出力表では、`playwright-report` の保存と「ジョブの要約（JSON レポートから集計）」の条件が「取り消し以外は常に」となっている。しかし `deno task build` 自体が失敗した場合（spec Edge Cases）や依存のインストールに失敗した場合は、レポートファイルが存在せず、要約ステップやアップロード処理が二次エラーを起こすおそれがある。
  2. 「同じ PR で新しい実行が始まったら、古い実行は取り消す」とあるが、`workflow_dispatch`（手動実行）を含めた `concurrency` グループの設計が明記されていない。`github.ref` だけでグループ化すると、同じブランチから異なる `base_url` を並行実行した際や PR 実行と重なった際に意図せず取り消される。
- **提案**:
  - テスト未実行（ビルド失敗等）のときは、レポートがない旨を要約に出し、アーティファクトのアップロードはファイルが存在する場合のみ行う（または `if-no-files-found: ignore`）ことを `contracts/ci-workflow.md` に明記する。
  - `concurrency.group` は `pull_request` では PR 番号単位、`workflow_dispatch` では互いに取り消さない設計（例: `github.run_id` を含める）を明記する。

---

#### 指摘 5
- **重要度**: 中
- **該当箇所**: [research.md](../../../specs/001-playwright-test-env/research.md)（R7）、[data-model.md](../../../specs/001-playwright-test-env/data-model.md)（ページ表示の基準）
- **問題**:
  1. 記事ページ（[post.njk](../../../src/_includes/layouts/post.njk)）には `div.og-preview` を契機に Netlify Edge Function（`/api/og/preview`）へリクエストするクライアントスクリプトがある。R7 の「サイト内の資源が 400 以上で失敗」に `fetch`/`XHR` を含める場合、将来テスト対象の記事やナビゲーション先ページに `og-preview` 等が含まれると、手元の静的サーバーでは 404 となり誤検知する可能性がある。
  2. 「主要な文書の応答が 200 以外」の判定対象が、リダイレクト途中（301/302）を含むのか最終応答のみなのか曖昧。また、`BASE_URL` に末尾スラッシュ付き（例: `https://developer.mamezou-tech.com/`）を渡した場合の正規化ルールが定義されていない。
- **提案**:
  - 「サイト内の資源」の対象リソース種別（例: `stylesheet` / `script` / `image` / `font` 等、`fetch`/`xhr` の扱い）と、Netlify 専用パス（`/api/*`, `/og/*`）の扱いを R7 と `data-model.md` に明記する。
  - 主要な文書の確認は最終応答が 200 であること、および `BASE_URL` の末尾スラッシュは正規化して比較・結合することを明記する。

---

#### 指摘 6
- **重要度**: 低
- **該当箇所**: [plan.md](../../../specs/001-playwright-test-env/plan.md)（Scale/Scope）、[data-model.md](../../../specs/001-playwright-test-env/data-model.md)（テストケースの一覧）
- **問題**: `plan.md` の Scale/Scope には「固定ページ 9＋言語切り替え 7＋ナビゲーション＋RSS 2」とあるが、`data-model.md` の `pages.spec.ts` を数えると、トップ(1) + 記事一覧 `/blogs/`, `/articles/`(2) + タグ(1) + 記事詳細 ja/en/zh(3) + 翻訳がない記事(1) = **8 件** となり一致しない。また、`navigation.spec.ts` のケース構成（3言語それぞれの記事ページでモバイルメニュー開閉とリンク取得を行い、リンク先確認だけ重複排除するのか）が読み取りにくい。
- **提案**: `plan.md` の件数内訳を `data-model.md` と揃え、`navigation.spec.ts` で3言語それぞれのページ上でナビゲーション表示・モバイルメニュー開閉を確認したうえで重複排除したリンク先を検証する旨を `data-model.md` に明記する。

---

#### 指摘 7
- **重要度**: 低
- **該当箇所**: [research.md](../../../specs/001-playwright-test-env/research.md)（R11）、[data-model.md](../../../specs/001-playwright-test-env/data-model.md)（テストケースの一覧）
- **問題**: spec FR-017 では「`/feed/` から `/feed/feed.xml` への転送」と表現されているが、[netlify.toml](../../../netlify.toml) の実際の設定は `status = 200`（URL を変えずに内容を返すリライト）である。`data-model.md` には「内容が返る」と正確に書かれているが、実装時に 301/302 リダイレクトを期待する誤解を防ぐため根拠を補記しておくと確実。
- **提案**: `research.md` R11 に「確認した事実: `netlify.toml` では `status = 200` のリライトとして定義されているため、HTTP 200 で `/feed/feed.xml` と同等の XML（記事1件以上）が返ることを確認する」と追記する。

---

#### 指摘 8
- **重要度**: 低
- **該当箇所**: [plan.md](../../../specs/001-playwright-test-env/plan.md)（Constitution Check 原則VIII）、[ci-workflow.md](../../../specs/001-playwright-test-env/contracts/ci-workflow.md)
- **問題**: `plan.md` には「必須チェックの手順を `docs/e2e-testing.md` に残す」とあるが、FR-006 / SC-007 の様子見期間（2週間・各ブランチ5回以上・誤検知と不安定0件）の確認方法と、ブランチ保護ルールの設定手順を `docs/e2e-testing.md` の記載対象として計画・契約側に明示できていない。
- **提案**: `docs/e2e-testing.md` に「様子見期間の完了条件の確認方法」と「ブランチ保護で必須チェック（`e2e`）を有効化する手順」を含めることを `plan.md` または `contracts/ci-workflow.md` に明記する。

### 対応

2026-12-21 にユーザーがすべての対応を決め、plan の成果物と spec に反映した。
「確認した事実」は、リポジトリで確かめた内容。

| # | 重要度 | 指摘の要約 | 対応 | 決めた人 | 理由・対応内容 |
|---|--------|------------|--------------|----------|----------------|
| 1 | 高 | 既存ワークフローの自動 PR では `e2e` が動かず、`main` を必須チェックにするとマージできなくなる | 採用 | ユーザー | 確認した事実: 3つのワークフローが `peter-evans/create-pull-request` を標準のトークンで使い、作成者 `github-actions` の PR を `main` に出している（直近の #2797〜#2802 など）。案A を採用: トークンを替える作業を別の機能として先に行い、`main` の必須チェックはそのあと。刷新ブランチは様子見のあと必須（spec FR-006・Assumptions、R9、ci-workflow.md） |
| 2 | 中 | 静的ファイルサーバーのバージョンが固定されていない | 採用 | ユーザー | `jsr:@std/http@<版>/file-server` と版を固定する（`--no-lock` は残す） |
| 3 | 中 | 追加の引数の渡し方と、Windows での環境変数の書き方が曖昧 | 採用 | ユーザー | `deno task` は追加の引数をコマンドの最後（`npx playwright test`）に付けるので `--` は不要と約束する。手順書に PowerShell の書き方（`$env:BASE_URL=...`）も載せる |
| 4 | 中 | ビルド失敗時のレポート・要約の扱いと、`concurrency` の設計がない | 採用 | ユーザー | レポートがないときは要約にその旨を出し、アップロードは `if-no-files-found: ignore`。`concurrency` は PR は PR 番号ごと、手動実行は実行ごと（取り消さない） |
| 5 | 中 | 記事ページの `/api/og/preview`（Netlify Edge Function）への fetch が手元で 404 になり誤検知する。文書の応答の判定対象と `BASE_URL` の末尾 `/` が曖昧 | 採用 | ユーザー | 確認した事実: `post.njk` が `div.og-preview` を見つけると `/api/og/preview` に fetch する（`netlify/edge-functions/og-preview.ts`）。「サイト内の資源」は stylesheet・script・image・font に限り、fetch・xhr は対象外とする。文書は最終の応答が 200 かで判定する。`BASE_URL` の末尾 `/` は取り除いて扱う |
| 6 | 低 | 件数の内訳が data-model と合わない、ナビゲーションのテストの構成が読み取りにくい | 採用 | ユーザー | 固定ページは 8 件に直す。ナビゲーションは「3言語の記事ページでメニューが出ることを確かめ、リンク先は重複を除いて確かめる」と明記する |
| 7 | 低 | `/feed/` は転送（リダイレクト）ではなく `status = 200` のリライト | 採用 | ユーザー | R11 に確認した事実として追記し、「200 で `/feed/feed.xml` と同じ XML が返る」ことを確かめると書く |
| 8 | 低 | 様子見の確認方法とブランチ保護の手順を手順書に含めることが明示されていない | 採用 | ユーザー | plan と ci-workflow.md に、手順書へ書く内容として明記する |

手順書のコマンドの不具合（zsh で対象が入らない）は、刷新ブランチで手順書を直した（コミット 365ac659）。

## 2回目（2026-12-21）

- 対象の版: 1回目の対応を反映した版
- 実行方法: 直した手順書のとおり、配列（TARGETS・REFS）で6ファイルと参考の spec.md、1回目の記録を貼り付けて実行した

### agy の指摘（原文）

`specs/001-playwright-test-env/` 配下の plan 成果物6ファイル（[plan.md](../../../specs/001-playwright-test-env/plan.md)、[research.md](../../../specs/001-playwright-test-env/research.md)、[data-model.md](../../../specs/001-playwright-test-env/data-model.md)、[quickstart.md](../../../specs/001-playwright-test-env/quickstart.md)、[commands.md](../../../specs/001-playwright-test-env/contracts/commands.md)、[ci-workflow.md](../../../specs/001-playwright-test-env/contracts/ci-workflow.md)）について、1回目の指摘の反映状況と新たな問題点の有無を確認しました。

#### 1回目の指摘の確認結果

1回目の指摘 #1〜#8 はいずれも漏れなく反映されており、未解決の項目はありません。

- **#1（高）**: 既存ワークフローの自動 PR（標準トークン）と `main` 必須チェックの関係・導入順序が [spec.md](../../../specs/001-playwright-test-env/spec.md)、[plan.md](../../../specs/001-playwright-test-env/plan.md)、[research.md](../../../specs/001-playwright-test-env/research.md)（R9）、[ci-workflow.md](../../../specs/001-playwright-test-env/contracts/ci-workflow.md) に一貫して明記済み
- **#2（中）**: 静的ファイルサーバーが `jsr:@std/http@1.1.4/file-server` と版固定され、`--no-lock` も維持済み
- **#3（中）**: `deno task e2e` / `e2e:test` の追加引数の渡し方（`--` 不要・Playwright 側のみに渡る）と、Windows（PowerShell）を含む環境変数の書き方が [commands.md](../../../specs/001-playwright-test-env/contracts/commands.md)・[quickstart.md](../../../specs/001-playwright-test-env/quickstart.md)・[research.md](../../../specs/001-playwright-test-env/research.md)（R12）に明記済み
- **#4（中）**: テスト未実行時の要約・`if-no-files-found: ignore` および `concurrency` グループ（PR は PR 番号ごと、手動実行は実行ごと）が [ci-workflow.md](../../../specs/001-playwright-test-env/contracts/ci-workflow.md)・[research.md](../../../specs/001-playwright-test-env/research.md)（R9）に明記済み
- **#5（中）**: サイト内資源の対象種別（`stylesheet`・`script`・`image`・`font`、`fetch`・`xhr` は対象外）、主要文書の最終応答 200 判定、`BASE_URL` の末尾 `/` 正規化が [research.md](../../../specs/001-playwright-test-env/research.md)（R7・R11）・[data-model.md](../../../specs/001-playwright-test-env/data-model.md)・[commands.md](../../../specs/001-playwright-test-env/contracts/commands.md) に明記済み
- **#6（低）**: 固定ページの件数内訳（8件）と `navigation.spec.ts` の確認構成が [plan.md](../../../specs/001-playwright-test-env/plan.md) と [data-model.md](../../../specs/001-playwright-test-env/data-model.md) で整合済み
- **#7（低）**: `/feed/` が `netlify.toml` の `status = 200` リライトである事実と確認内容が [research.md](../../../specs/001-playwright-test-env/research.md)（R11）・[data-model.md](../../../specs/001-playwright-test-env/data-model.md)・[quickstart.md](../../../specs/001-playwright-test-env/quickstart.md) に反映済み
- **#8（低）**: 様子見期間の完了条件の確認方法とブランチ保護設定手順を `docs/e2e-testing.md` に含める方針が [plan.md](../../../specs/001-playwright-test-env/plan.md)・[ci-workflow.md](../../../specs/001-playwright-test-env/contracts/ci-workflow.md) に明記済み

#### 新しい指摘

指摘なし

### 対応

新しい指摘はなし。

## 結果

- 回数: 2回
- 終わった理由: 2回目で重要度「高」「中」の新しい指摘がなくなった（指摘なし）
- 残った指摘: なし
