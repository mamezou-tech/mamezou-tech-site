# Tasks: Playwright による自動テスト環境の構築

**Input**: `specs/001-playwright-test-env/` の設計文書（plan.md、spec.md、research.md、data-model.md、contracts/、quickstart.md）

**Prerequisites**: plan.md（必須）、spec.md（必須）

**Tests**: この機能では、Playwright のテストそのものが成果物になる（constitution 原則IV）。各ストーリーの「完了の確認」は、
quickstart.md の手順でテストを実際に動かして確かめる。テストを先に書くことは必須にしない。

**Organization**: タスクはユーザーストーリーごとにまとめ、ストーリーごとに実装・確認できるようにする。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 並行して進められる（別のファイルで、終わっていないタスクに依存しない）
- **[Story]**: 対応するユーザーストーリー（US1〜US5）
- 説明には、変更するファイルのパスを書く

## Path Conventions

- テスト一式は `e2e/`（Node.js の依存はここに閉じる）。plan.md の Project Structure に従う
- 既存のサイトのソース（`src/`、`lume/`、`_config.ts`）、`netlify.toml`、`build-netlify.sh`、既存のワークフローは変えない（FR-014）
- コミットはこの機能のブランチ `001-playwright-test-env` で行う（すべてこの機能のための変更）

---

## Phase 1: Setup（共通の準備）

**Purpose**: `e2e/` の土台と、コマンドの入り口を用意する

- [X] T001 `e2e/package.json` を作る（`private: true`、`engines.node: ">=22"`、devDependencies に `@playwright/test` を `1.66.1` で固定、scripts に `test: "playwright test"`）。`e2e/` で `npm install` を実行して `e2e/package-lock.json` を作り、`npx playwright install chromium` で Chromium を準備する（research R1）
- [X] T002 [P] `.gitignore` に `e2e/test-results/`、`e2e/playwright-report/`、`e2e/results.json` を追加する（`node_modules` は既存の指定で除外済み）
- [X] T003 [P] `deno.json` の `tasks` に `"e2e": "deno task build && cd e2e && npx --no-install playwright test"` と `"e2e:test": "cd e2e && npx --no-install playwright test"` を追加する。ほかの設定（`fmt`、`imports`、`lock` など）は変えない（research R12、contracts/commands.md）

---

## Phase 2: Foundational（すべてのストーリーの前提）

**Purpose**: どのテストからも使う設定・データ・共通フィクスチャ

**⚠️ CRITICAL**: この段階が終わるまで、ユーザーストーリーの作業は始めない

- [X] T004 `e2e/playwright.config.ts` を作る
  - `testDir: "./tests"`、プロジェクト `desktop`（Chromium、1280×800）と `mobile`（`devices["Pixel 7"]`）（research R8）
  - `BASE_URL` は前後の空白を除いて空でないときだけ有効とみなす。有効なら末尾の `/` を取り除いて `use.baseURL` にし、`webServer` を設定しない。なければ `http://127.0.0.1:${E2E_PORT ?? 4173}` を使い、
    `webServer` で `deno run --no-lock --allow-net --allow-read jsr:@std/http@1.1.4/file-server ../public --host 127.0.0.1 --port <port>` を起動する
    （`reuseExistingServer: false`、research R2・R11）
  - `BASE_URL` がなく `../public/` のフォルダがないときは、「先に `deno task build` を実行してください」と示して終了する（contracts/commands.md）。
    `public/` の中の個別のファイル（`index.html` など）は確かめない（消したときはテストが失敗して記録が残るようにするため）
  - `retries: process.env.CI ? 1 : 0`、`use.screenshot: "only-on-failure"`、`use.trace: "retain-on-failure"`（research R10）
  - レポーター: `list`、`html`（`open: "never"`、出力 `playwright-report`）、`json`（出力 `results.json`）。CI ではさらに `github`
- [X] T005 [P] `e2e/data/fixed-pages.ts` に固定ページの定義を書く（`top`、`lists`、`tag`、`translatedArticle.ja/en/zh`、`untranslatedArticle`、`feed`、`feedRewriteFrom`）。値は research R5、決まりは data-model.md の「固定ページの定義」に従う
- [X] T006 `e2e/fixtures/test.ts` に共通フィクスチャを作る（`@playwright/test` の `test` を拡張して `test` と `expect` を再エクスポート）（research R6・R7、data-model.md「ページ表示の基準」）
  - `baseURL` と異なるオリジンへのリクエストをすべて遮断する。遮断したもののうちページ移動（メインフレームのナビゲーション）は「外部へのページ移動」として記録する（FR-012、FR-019）
  - ページの読み込み前に、`window.algoliasearchNetlify` と `window.ClipboardJS` を何もしないスタブとして定義する（スタブの一覧は1か所の配列にまとめ、理由をコメントに書く）
  - `pageerror`、同じオリジンの stylesheet・script・image・font の応答 400 以上と `requestfailed` を記録する（fetch・xhr は対象外）
  - メインフレームの文書の、転送を経た最終の応答が 200 以外なら記録する（`page.goto` だけでなく、リンクを押して移動したときも対象）
  - 主要な文書を開いて最終の応答が 200 かを確かめるヘルパー `gotoOk(page, path)` を用意する
  - テストの終わりに、記録が1件でもあればその内容を示して失敗させる

**Checkpoint**: 設定と共通フィクスチャがそろい、テストを書き始められる

---

## Phase 3: User Story 1 - 手元でサイトの自動テストを実行する (Priority: P1) 🎯 MVP

**Goal**: コマンド1つでビルドからテストまで動き、失敗したときに原因を調べられる

**Independent Test**: quickstart.md の確認1〜3（`deno task e2e` で成功、`deno task e2e:test` で再実行、壊したときに失敗と記録が残る）

- [X] T007 [US1] `e2e/tests/pages.spec.ts` に、最初のテストとしてトップページ（`fixedPages.top`）の表示のテストを書く（`gotoOk` と、見出し・記事の一覧が表示されることの確認）
- [X] T008 [US1] quickstart.md の確認1・2を行う: `deno task e2e` と `deno task e2e:test` が `desktop`・`mobile` の両方で成功し、件数が表示されること。`deno task e2e:test tests/pages.spec.ts` のように引数が Playwright に渡ること
- [X] T009 [US1] quickstart.md の確認3を行う: `public/index.html` を消して失敗と理由の表示、`e2e/test-results/` のスクリーンショット・トレース、`npx playwright show-report` を確かめる。あわせて、`public/` のフォルダがないときの案内（T004）と、ポート 4173 を別のプロセスが使っているときに理由を示して止まることを確かめる。さらに、一時的なテストで外部の URL（例: `https://example.com/`）へページ移動させ、「外部へのページ移動」として失敗することを確かめてから、その一時的なテストを消す（FR-019）。確認のあと `deno task build` で `public/` を作り直す

**Checkpoint**: 手元でテストを動かし、失敗を調べられる（MVP）

---

## Phase 4: User Story 2 - 変更のたびに自動でテストが走る (Priority: P1)

**Goal**: PR ごとにビルドとテストが自動で動き、結果が PR に出る（必須チェックは運用で段階的に有効にする）

**Independent Test**: quickstart.md の確認6（成功する PR と失敗する PR で、チェック・要約・アーティファクトを確かめる）

- [X] T010 [P] [US2] `e2e/scripts/summary.mjs` を作る（Node.js の標準機能だけで書く）。`e2e/results.json` を読み、成功・失敗・不安定（flaky）・スキップの件数と、失敗・不安定なテストの名前を Markdown で `$GITHUB_STEP_SUMMARY` に追記する。`results.json` がないときは「テストを実行していない（ビルドの失敗など）」と書く（contracts/ci-workflow.md）
- [X] T011 [US2] `.github/workflows/e2e.yml` を作る（contracts/ci-workflow.md、research R9）
  - `on`: `pull_request`（branches: `main`、`feature/renew-desgin-2026`、types: opened・synchronize・reopened、パスの絞り込みなし）。`workflow_dispatch` は作らない
  - `concurrency`: `e2e-pr-${{ github.event.pull_request.number }}`（`cancel-in-progress: true`）
  - ジョブ名 `e2e`、`runs-on: ubuntu-latest`、`timeout-minutes: 20`、`permissions: contents: read`
  - 手順: checkout → `denoland/setup-deno@v2`（`v2.x`）→ `actions/setup-node`（`22`、`e2e/package-lock.json` で npm のキャッシュ）→ `npm ci`（`e2e/`）→ `npx playwright install --with-deps chromium`（`e2e/`）→ `deno task build` → テスト（`deno task e2e:test`）→ `node scripts/summary.mjs`（作業フォルダ `e2e/`、`if: ${{ !cancelled() }}`）→ `actions/upload-artifact` で `playwright-report` と `test-results` を、どちらも `if: ${{ !cancelled() }}`・`retention-days: 14`・`if-no-files-found: ignore` で保存（`test-results` は失敗した回の記録しかないため、不安定なテストの記録も残り、全件成功なら何も保存されない）
- [ ] T012 [US2] quickstart.md の確認6を行う: `feature/renew-desgin-2026` に向けて、成功する PR（Draft にし、T023 の agy レビューが終わるまでマージしない）と失敗する PR（その時点でテストの対象になっている `fixedPages.top` を存在しないパスに変える）を作り、`e2e` のチェック、20 分以内の結果、ジョブの要約、アーティファクトを確かめる。失敗用の PR は確認のあと閉じる（ブランチのプッシュと PR の作成は、事前にユーザーの了承を得る）

**Checkpoint**: PR ごとに自動でテストが動き、結果を確かめられる

---

## Phase 5: User Story 3 - 現行サイトの主要な画面と機能が守られている (Priority: P2)

**Goal**: data-model.md の初期のテストケースがすべてそろい、現行サイトで成功する

**Independent Test**: quickstart.md の確認1・3・4（すべて成功、壊すと失敗、10 回続けて同じ結果）

- [X] T013 [P] [US3] `e2e/tests/pages.spec.ts` に残りの固定ページの表示のテストを加える: 記事一覧 `/blogs/`・`/articles/`（記事の一覧がある）、タグ `/tags/aws/`（記事の一覧がある）、記事詳細 ja・en・zh・翻訳がない記事（見出しと本文がある）。合計 8 件（FR-008）
- [X] T014 [P] [US3] `e2e/tests/lang-switch.spec.ts` を作る: 3言語の記事の各ページから、ほかの2言語へのリンク（`.lang-switch__link-ja/en/zh`）で移動し、移動先が `fixedPages.translatedArticle` の対応する URL で、見出しと本文が表示されること（6通り。応答が 200 かは共通フィクスチャが確かめる）。翻訳がない記事では、言語切り替えのリンクがあればその先がすべて表示されること（FR-009）
- [X] T015 [P] [US3] `e2e/tests/navigation.spec.ts` を作る: 3言語の記事ページのそれぞれで、ナビゲーションのメニュー（`.tdbc-sitenav .menu`）にサイト内リンクがあること（`mobile` では `label[for="menu-toggle"]` を押してメニューを開く）。集めたサイト内リンクの重複を除き、それぞれ `gotoOk` で開いて、主要な見出しか本文が表示されること（FR-008 の基準）。サイトの外へのリンクは対象外（FR-010）
- [X] T016 [P] [US3] `e2e/tests/feed.spec.ts` を作る: `/feed/feed.xml` が 200 で、XML として読み取れ（ページの `DOMParser` などで解析エラーがない）、記事（`item` または `entry`）が1件以上あること（FR-010）。`/feed/` のテストは `BASE_URL` があるときだけ実行し、200 で `/feed/feed.xml` と同じ XML（記事1件以上）を返すこと（`BASE_URL` がなければ `test.skip`、FR-017・research R11）
- [X] T017 [US3] quickstart.md の確認1・3・4を行う: すべて成功すること（SC-003）、ページを消す・本文を空にする・`public/css/style.css` を消すとそれぞれ失敗すること（SC-004）、1回のビルドに対して `deno task e2e:test` を 10 回続けて同じ結果になること（SC-005）。不安定なテストがあれば直す

**Checkpoint**: 初期のテストがそろい、安定して成功する

---

## Phase 6: User Story 4 - 公開済みのサイトに対してテストを実行する (Priority: P3)

**Goal**: `BASE_URL` を指定して、組み立てずに公開済みのサイトへ同じテストを実行できる

**Independent Test**: quickstart.md の確認5（本番サイトの URL で実行し、`/feed/` のテストも成功する）

- [X] T018 [US4] quickstart.md の確認5を行う: `BASE_URL=https://developer.mamezou-tech.com deno task e2e:test` と、末尾に `/` を付けた URL の両方で、サーバーを起動せずにすべてのテスト（`/feed/` を含む）が成功すること。外部へのページ移動の検出が、指定した URL のオリジンを基準に働くこと

**Checkpoint**: プレビュー環境や本番に対してもテストできる

---

## Phase 7: User Story 5 - 新しいテストを迷わず追加できる (Priority: P3)

**Goal**: 手順書だけで、テストの追加・実行・失敗の調査ができる

**Independent Test**: quickstart.md の確認7（作業に関わっていないメンバーが 30 分以内にテストを1つ追加できる）

- [X] T019 [US5] `docs/e2e-testing.md` を日本語で書く（FR-013、plan の原則VIIIの行、contracts/ci-workflow.md）
  - 準備（Node.js 22 以上、`e2e/` で `npm ci`、`npx playwright install chromium`）とコマンド（`deno task e2e`、`deno task e2e:test`、引数の渡し方、macOS・Linux と PowerShell での `BASE_URL` の書き方）
  - テストの書き方（`e2e/fixtures/test.ts` の `test` と `gotoOk` を使う、ページ表示の基準が自動で当たること、例として既存のテスト）
  - 失敗の調べ方（画面の出力、`e2e/test-results/`、`npx playwright show-report`、CI のジョブの要約とアーティファクト、不安定なテストの見方）
  - 固定ページ（`e2e/data/fixed-pages.ts`）の選び方と、削除・変更されたときの差し替え手順
  - 外部ライブラリのスタブ（`e2e/fixtures/test.ts`）を、外部ライブラリが変わったときに直す手順
  - 必須チェックの運用: 様子見の終わりの確かめ方（2週間、各ブランチ 5 回以上、誤検知と不安定が 0 件）、ブランチ保護で `e2e` を必須にする手順、`main` は自動 PR のトークンを替える作業のあとにすること
- [X] T020 [P] [US5] `README.md` に、テストの手順書 `docs/e2e-testing.md` へのリンクを追加する

**Checkpoint**: 手順書がそろい、ほかのメンバーもテストを追加できる

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: 既存への影響の確認と、仕上げのレビュー

- [X] T021 既存への影響がないことを確かめる（FR-014）: `deno fmt --check` の結果が導入前と同じこと、`git diff feature/renew-desgin-2026 --stat` で `src/`、`lume/`、`_config.ts`、`netlify.toml`、`build-netlify.sh`、既存のワークフロー、`deno.lock` に変更がないこと、`deno task build` の出力が変わらないこと
- [ ] T022 quickstart.md の確認1〜6を、最初から通しで行う（確認7は、T019 のあとにメンバーに依頼する）
- [X] T023 実装の差分を agy にレビューしてもらう（`docs/ai-cross-review.md` の手順、記録は `specs/001-playwright-test-env/reviews/04-implement.md`、最大3回のループ）

---

## 実装の後の運用（このタスク一覧の範囲外）

- 様子見の期間（2週間、各ブランチ 5 回以上の自動実行）を経て、誤検知と不安定なテストが 0 件なら、管理者が `feature/renew-desgin-2026` のブランチ保護で `e2e` を必須にする（SC-007、FR-006）
- `main` は、既存の3つのワークフローが PR を作るときのトークンを替える別の機能が終わってから必須にする
- 作業に関わっていないメンバーに、quickstart.md の確認7（SC-006）を依頼する

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup（Phase 1）**: 依存なし。すぐ始められる
- **Foundational（Phase 2）**: Setup のあと。すべてのストーリーの前提
- **User Stories（Phase 3〜7）**: Foundational のあと
  - US1（P1）を最初に行う（MVP）
  - US2（P1）は US1 のあと（自動実行で動かすテストが少なくとも1つ要るため）
  - US3（P2）は US1 のあと。US2 と並行してよい
  - US4（P3）は US3 の T016（`/feed/` のテスト）のあと
  - US5（P3）は US1〜US4 の内容がそろってから書くと手戻りが少ない
- **Polish（Phase 8）**: すべてのストーリーのあと

### User Story Dependencies

- **US1**: Foundational のあと。ほかのストーリーに依存しない
- **US2**: US1 の T007（テストが1つある）に依存
- **US3**: US1 の T007（`pages.spec.ts` がある）に依存。T013 は T007 と同じファイルを編集する
- **US4**: US3 の T016 に依存
- **US5**: 内容は US1〜US4 に依存（独立して書き始めることはできる）

### Within Each User Story

- テストを書いたら、quickstart.md の該当する確認で実際に動かし、成功してからストーリーを完了とする
- 設定（T004）と共通フィクスチャ（T006）を変えたら、すべてのテストをもう一度動かす

### Parallel Opportunities

- Phase 1: T002 と T003 は並行できる（T001 とも別ファイル）
- Phase 2: T005 は T004・T006 と並行できる
- Phase 4: T010 は T011 と並行できる
- Phase 5: T013〜T016 はすべて別ファイルなので並行できる
- Phase 7: T020 は T019 と並行できる

---

## Parallel Example: User Story 3

```bash
# US3 のテストは別ファイルなので、まとめて進められる
Task: "T013 e2e/tests/pages.spec.ts に残りの固定ページの表示のテストを加える"
Task: "T014 e2e/tests/lang-switch.spec.ts を作る"
Task: "T015 e2e/tests/navigation.spec.ts を作る"
Task: "T016 e2e/tests/feed.spec.ts を作る"
```

---

## Implementation Strategy

### MVP First（User Story 1 のみ）

1. Phase 1: Setup
2. Phase 2: Foundational（すべての前提）
3. Phase 3: User Story 1
4. **止めて確認**: quickstart.md の確認1〜3
5. この時点で、手元でテストを動かせる

### Incremental Delivery

1. Setup + Foundational → 土台ができる
2. US1 → 手元で動く（MVP）
3. US2 → PR ごとに自動で動く（この時点から様子見の期間を数え始められる）
4. US3 → 初期のテストがそろう
5. US4 → 公開済みのサイトにも実行できる
6. US5 → 手順書がそろう
7. Polish → 既存への影響の確認と agy のレビュー

### 注意

- T012 は、ブランチのプッシュと PR の作成を伴う。実行の前にユーザーの了承を得る
- 様子見の期間は、US2 を含む変更が対象のブランチに入ってから数え始める
