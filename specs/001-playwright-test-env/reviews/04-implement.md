# agy レビュー: implement の後（PR を作る前）

- 対象: `git diff feature/renew-desgin-2026`（`specs/` と `e2e/package-lock.json` を除く。未コミットの変更を含む）

## 1回目（2026-12-21）

- 対象の版: T001〜T021 を終えた時点（手元で 40 件成功・2 件スキップ、本番の URL で 42 件成功、10 回連続で同じ結果）
- 実行方法: 手順書のとおり、差分（843 行）と spec・plan などを貼り付けて実行した。観点に「バグ」「テストの不足」などを加えた

### agy の指摘（原文）

実装差分および仕様・計画（`spec.md` / `plan.md` / `data-model.md` / `contracts/` / `constitution.md` / `CLAUDE.md`）を確認したレビュー結果です。全体として仕様・憲法に沿った簡潔な構成ですが、バグ・不安定化リスク・誤検知の観点で以下の指摘があります（ファイルは変更していません）。

---

#### 1. CI の要約スクリプトがグローバルエラー（`report.errors`）を拾わず「失敗 0」と表示する
- **重要度**: 中
- **該当箇所**: [summary.mjs](../../../e2e/scripts/summary.mjs)
- **問題**: `webServer` の起動失敗、テストファイルの構文・型エラー、CI での `forbidOnly` 違反（`test.only` 混入）など、テストケース実行前に Playwright が失敗した場合も、`results.json` は生成されます（`stats` はすべて `0`、`suites` は空、`errors` 配列にエラー情報が入る）。現在の `summary.mjs` は `report.errors` を参照していないため、ジョブ自体は失敗しているのに Job Summary に「成功 0 / 失敗 0 / 不安定 0 / スキップ 0」とだけ出力され、原因がわかりません。
- **提案**: `report.errors` が 1 件以上ある場合、「テストの実行前エラー」などの見出しでメッセージ（先頭数件）を要約に出力してください。あわせて `JSON.parse` 失敗時のフォールバックもあると安全です。

---

#### 2. ナビゲーションのリンク検証が 1 テスト内で直列遷移しており、タイムアウトで不安定になりやすい
- **重要度**: 中
- **該当箇所**: [navigation.spec.ts](../../../e2e/tests/navigation.spec.ts)、[playwright.config.ts](../../../e2e/playwright.config.ts)
- **問題**: `ナビゲーションのサイト内リンクの先が、それぞれ表示される` は、1 つのテストの中で 3 言語の記事ページ（3 回）＋ナビゲーション内の全サイト内リンクを直列に `gotoOk` しています。`playwright.config.ts` ではテストタイムアウトが既定の 30 秒のままのため、CI（並列実行で負荷が高い状態）や `BASE_URL` 指定時（ネットワーク越し）に 30 秒を超過して不安定（flaky）になりやすい構造です。
- **提案**: このテストに `test.slow()`（タイムアウトを 3 倍に延長）または明示的な `test.setTimeout(...)` を設定してください。

---

#### 3. 言語切り替えのクリック遷移後に `load` 完了を待っておらず、遷移先の資源エラーや `pageerror` を見逃すおそれがある
- **重要度**: 中
- **該当箇所**: [lang-switch.spec.ts](../../../e2e/tests/lang-switch.spec.ts)
- **問題**: `.click()` のあとに `expect(page).toHaveURL(...)` と `expectArticle(page)` のみを実行しています。`page.goto()` と異なり、これらは遷移先ページの `load` イベント完了を待たないため、見出しと本文が表示された直後にテストが終了し、遅れて読み込まれる CSS・画像・スクリプトの 404 や `load` 時の `pageerror` を `siteGuard` が検知する前にページが閉じられる可能性があります。
- **提案**: `expect(page).toHaveURL(...)` の直後に `await page.waitForLoadState("load")` を追加し、`gotoOk` と同じ読み込み完了基準で遷移先を検証してください。

---

#### 4. `gotoOk` と `siteGuard` で HTTP `304` の扱いが食い違っている
- **重要度**: 中
- **該当箇所**: [test.ts](../../../e2e/fixtures/test.ts)、[test.ts](../../../e2e/fixtures/test.ts)
- **問題**: `siteGuard`（およびファイル先頭コメント）では最終応答 `200` または `304` を正常としていますが、`gotoOk` は `expect(response!.status()).toBe(200)` で `200` のみを許容しています。同一テスト（同一コンテキスト）内で同じ URL を再訪した場合（静的サーバーの `ETag`/`Last-Modified` や `BASE_URL` 先のキャッシュ応答など）、`304 Not Modified` が返ると `gotoOk` で誤検知します。
- **提案**: `gotoOk` でも `expect([200, 304], ...).toContain(response!.status())` のように `siteGuard` と基準を揃えてください。

---

#### 5. `E2E_PORT` に空文字や不正な値が渡された場合のバリデーションがない
- **重要度**: 低
- **該当箇所**: [playwright.config.ts](../../../e2e/playwright.config.ts)
- **問題**: `E2E_PORT=""` だと `Number("") === 0`、`E2E_PORT="abc"` だと `NaN` となり、`http://127.0.0.1:NaN` や `--port NaN` で分かりにくいエラーになります。
- **提案**: `process.env.E2E_PORT?.trim()` が空なら既定値 `4173` を使い、1〜65535 の整数でない場合は理由を示して終了するようにしてください。

---

#### 6. `href` が空・欠落している `<a>` に対する扱いが緩い／例外で落ちる
- **重要度**: 低
- **該当箇所**: [lang-switch.spec.ts](../../../e2e/tests/lang-switch.spec.ts)、[navigation.spec.ts](../../../e2e/tests/navigation.spec.ts)
- **問題**:
  - `lang-switch.spec.ts` では `getAttribute("href") ?? ""` としているため、`href=""` や `href` 欠落の壊れたリンクがあっても `gotoOk(page, "")` がトップページ（200）を開いてしまい見逃します。また相対パスだった場合も現在ページ基準ではなく `baseURL` 基準で解決されます。
  - `navigation.spec.ts` では `menu.locator("a")` に `href` のない `<a>` が混ざると `a.href` が `""` になり、`new URL("")` が `TypeError` で落ちます。
- **提案**: `lang-switch.spec.ts` では `href` が空でないことをアサートした上で解決済み URL（`a.href`）で遷移確認する、`navigation.spec.ts` では `menu.locator("a[href]")` にする（または空文字を除外する）と堅牢です。

---

#### 7. `deno.json` の `npx playwright test` は依存未導入時に意図しない挙動になり得る
- **重要度**: 低
- **該当箇所**: [deno.json](../../../deno.json)
- **問題**: 初回の `cd e2e && npm ci` を忘れた状態で `deno task e2e:test` を実行すると、`npx playwright test` が npm から `playwright` のインストール確認プロンプトを出して止まることがあります。
- **提案**: `npx --no-install playwright test` にすると、依存未導入時に即座にエラーとなり手順漏れに気づきやすくなります。

---

#### 8. 手順書のサンプルコードに未使用の import がある
- **重要度**: 低
- **該当箇所**: [e2e-testing.md](../../../docs/e2e-testing.md)
- **問題**: `import { expectHeading, expectPostList, gotoOk, test } from "../fixtures/test.ts";` のうち、`expectPostList` がコード例の中で使われていません。
- **提案**: 未使用の `expectPostList` を削除するか、コード例の中で使用してください。

### 対応

2026-12-21 にユーザーがすべて採用と決め、実装に反映した。直したあとも手元で 40 件成功・2 件スキップ。

| # | 重要度 | 指摘の要約 | 対応 | 決めた人 | 理由・対応内容 |
|---|--------|------------|--------------|----------|----------------|
| 1 | 中 | テストの実行前のエラー（`report.errors`）が要約に出ない | 採用 | ユーザー | `report.errors` があれば先頭の数件を要約に出す。`results.json` が壊れているときも理由を出す。一時的に `test.only` を入れて CI=1 で実行し、要約にエラーが出ることを確かめた |
| 2 | 中 | ナビゲーションのリンク先を1つのテストで順に開くので、30 秒の上限で不安定になりやすい | 採用 | ユーザー | このテストに `test.slow()` を付ける（上限が3倍になる）。手元では 16 ページで数秒だが、CI と `BASE_URL` 指定時に余裕を持たせる |
| 3 | 中 | 言語切り替えで移動したあと、読み込みの完了を待っていない | 採用 | ユーザー | 移動の確認のあとに `page.waitForLoadState("load")` を加える |
| 4 | 中 | `gotoOk` は 200 だけ、共通フィクスチャは 200・304 を許していて基準が違う | 採用 | ユーザー | `gotoOk` も 200・304 を許す |
| 5 | 低 | `E2E_PORT` が空や不正な値のときの確認がない | 採用 | ユーザー | 空なら既定の 4173、1〜65535 の整数でなければ理由を示して止める |
| 6 | 低 | `href` が空・欠落したリンクの扱いが緩い／例外で落ちる | 採用 | ユーザー | 言語切り替えは `href` が空でないことを確かめ、解決済みの URL で開く。ナビゲーションは `a[href]` に絞る |
| 7 | 低 | 依存を入れていないと `npx` がインストールの確認で止まることがある | 採用 | ユーザー | `deno.json` のタスクを `npx --no-install playwright test` にする |
| 8 | 低 | 手順書の例に使っていない import がある | 採用 | ユーザー | 例から `expectPostList` を消す |

## 2回目（2026-12-21）

- 対象の版: 1回目の対応を反映した版
- 実行方法: 1回目と同じ（1回目の記録も貼り付けた）

### agy の指摘（原文）

2回目の実装レビュー結果です（ファイルは変更していません）。

#### 1回目の指摘の確認

1回目の指摘 #1〜#8 はすべて解消されていることを確認しました。

- **#1（解決済み）**: [summary.mjs](../../../e2e/scripts/summary.mjs) で `report.errors`（先頭5件＋残り件数）の出力と `JSON.parse` 失敗時のフォールバックが実装されています。
- **#2（解決済み）**: [navigation.spec.ts](../../../e2e/tests/navigation.spec.ts) の全リンク検証テストに `test.slow()` が追加されています。
- **#3（解決済み）**: [lang-switch.spec.ts](../../../e2e/tests/lang-switch.spec.ts) で `toHaveURL` の直後に `page.waitForLoadState("load")` が追加されています。
- **#4（解決済み）**: [test.ts](../../../e2e/fixtures/test.ts) の `gotoOk` で `200` / `304` の両方を許容し、`siteGuard` と基準が揃っています。
- **#5（解決済み）**: [playwright.config.ts](../../../e2e/playwright.config.ts) で `E2E_PORT` の空文字および範囲外・非整数のバリデーションが追加されています。
- **#6（解決済み）**: [lang-switch.spec.ts](../../../e2e/tests/lang-switch.spec.ts) の空 `href` 検証と解決済み URL での遷移、[navigation.spec.ts](../../../e2e/tests/navigation.spec.ts) の `a[href]` 絞り込みが反映されています。
- **#7（解決済み）**: [deno.json](../../../deno.json) の `e2e` / `e2e:test` で `npx --no-install playwright test` が使われています。
- **#8（解決済み）**: [e2e-testing.md](../../../docs/e2e-testing.md) のサンプルコードから未使用の `expectPostList` が削除されています。

---

#### 新たな指摘

**指摘なし**

差分全体（テストコード、共通フィクスチャ、Playwright 設定、要約スクリプト、[e2e.yml](../../../.github/workflows/e2e.yml)、手順書）を、バグ・テストの不足・誤検知／不安定化リスク・CI 設定および `spec.md` / `plan.md` / `constitution.md` との整合性の観点で再確認しましたが、新たな問題は見つかりませんでした。

### 対応

新しい指摘はなし。

## 結果

- 回数: 2回
- 終わった理由: 2回目で新しい指摘がなくなった
- 残った指摘: なし

## 補足: PR #2806 での豆香のレビュー（2026-12-21〜22）

agy とは別に、PR に付く豆香（mameka）のレビューを受けて対応した。いずれもユーザーがおすすめの案で採用と決めた。

| 回 | 指摘の要約 | 対応 |
|----|------------|------|
| 1 | ナビの内部リンクが本番の絶対 URL になっても見逃す | テスト対象ではない本番のサイトを指すリンクを失敗にした（aa2bb500） |
| 1 | フィードが本番へ転送されても成功する | 転送をたどらずに 200 を確かめるようにした（aa2bb500） |
| 1 | 手順書の 200 と実装の 200・304 が食い違う | 手順書をそろえた（aa2bb500） |
| 2 | `page.route` は転送の最初の URL でしか呼ばれず、外部への転送を見逃す | 共通フィクスチャで、転送先（`request.redirectedFrom()`）と移った先（`framenavigated`）のオリジンを確かめるようにした。全パスを本番へ 301 で転送する仮のサーバーで、8 件成功だったものが 8 件失敗になることを確かめた |
| 2 | `/feed/` と比べるために取ったフィードの 200 を確かめていない | 200 の確認を足した |
| 2 | `GITHUB_TOKEN` で作った PR では `e2e` が「動かない」は誤りで、「承認待ち」で作られる | 公式ドキュメントで確かめ、spec・research・contracts/ci-workflow.md・手順書の説明を訂正した。`main` を必須にするのはトークンを替えたあと、という方針は変えない（自動の PR のたびに手で承認が必要になるため） |
| 3 | 外部への転送は検出できるが、通信そのものは止められていない（FR-012） | `page.route` の中でサイト内の通信を転送をたどらずに取りに行き、転送先を1段ずつ確かめてから応答をブラウザーに返すようにした。テスト対象の外へ出る転送は送る前に止める。同一オリジン→別ポートへ転送する仮のサーバーで、受信が 1 件から 0 件になることを確かめた |
| 3 | ページ移動以外（画像など）の転送まで失敗にしている | 失敗にするのはメインフレームのページ移動だけにし、資源の転送は止めるだけにした。画像の転送でテストが成功し、受信が 0 件であることを確かめた |
