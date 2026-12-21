# Implementation Plan: Playwright による自動テスト環境の構築

**Branch**: `001-playwright-test-env` | **Date**: 2026-12-21 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-playwright-test-env/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

現行サイトに対して、Playwright による自動テストを手元と GitHub Actions の両方で動かせるようにする。
テストは `e2e/` に置き、Node.js で動かす（Playwright が公式に対応するランタイム）。ビルド結果の `public/` を
Deno の静的ファイルサーバーで配信してテストし、外部への通信は遮断する。入り口は `deno task e2e`（ビルドからテストまで）と
`deno task e2e:test`（テストだけ、`BASE_URL` で公開済みのサイトにも実行）。PR ごとに新しいワークフロー `e2e` が動き、
様子見の期間を経て必須チェックにする。調査の詳細は [research.md](./research.md)。

## Technical Context

**Language/Version**: TypeScript。テストは Node.js 22 以上で実行。サイトのビルドは既存どおり Deno 2.x（手元で確認: 2.9.9）

**Primary Dependencies**: `@playwright/test`（実装時点の最新の安定版を `e2e/package-lock.json` で固定）、
Chromium（Playwright が配布するもの）、`jsr:@std/http@1.1.4` の静的ファイルサーバー（Deno。URL で版を固定し、`--no-lock` で実行）

**Storage**: N/A（テスト結果はファイルとして `e2e/test-results/`、`e2e/playwright-report/` に出力し、CI では 14 日間のアーティファクト）

**Testing**: Playwright Test（この機能そのもの）。プロジェクトは `desktop`（1280×800）と `mobile`（Pixel 7）の2つ、どちらも Chromium

**Target Platform**: 開発者の PC（macOS / Linux / Windows）、GitHub Actions の `ubuntu-latest`

**Project Type**: 静的サイト（Lume）に E2E テストを追加する

**Performance Goals**: 手元でビルドからテストまで 15 分以内、テストだけなら 5 分以内（SC-001）。PR の結果まで 20 分以内（SC-002）。
確認した事実: 手元のビルドは 28 秒（約 2,500 ページ）

**Constraints**: 既存のビルド・デプロイ・ワークフロー・記事の書き方・`deno fmt` を変えない（FR-014）。外部への通信を遮断する（FR-012）。
リポジトリ直下に `package.json` を置かない（R1）

**Scale/Scope**: 初期のテストは 4 ファイル・約 20 ケース（固定ページの表示 8＋言語切り替え 7＋ナビゲーション 2＋RSS 2）× 画面幅 2

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

constitution v1.2.0 に対する確認。

| 原則 | 確認 | 判定 |
|------|------|------|
| I. 既存コンテンツとの互換性 | 記事・URL・RSS は変えない。テストで URL・RSS・言語切り替えを守る | ✅ |
| II. デザインは Figma を正とする | 画面のデザインを変えないため対象外 | ✅（対象外） |
| III. 既存スタックでシンプルに | Node.js と `@playwright/test` を追加する。理由は R1 と下の Complexity Tracking に記録。サイトは静的のまま。ブラウザの種類の追加や見た目の差分の仕組みは作らない | ✅（理由を記録） |
| IV. Playwright による自動テスト | この機能そのもの。GitHub Actions で自動実行し、様子見のあと必須チェックにする（spec FR-006 で合意済みの段階的な導入）。`main` は、既存のワークフローの自動 PR でもテストが動くようにする別の機能のあとに必須にする（R9） | ✅ |
| V. プレビュー環境で検証してから本番へ | ビルドとテストを PR ごとに実行。`BASE_URL` でプレビュー環境にもテストできる。lint は v1.2.0 で必須項目から外れている | ✅ |
| VI. パフォーマンスを維持する | 公開するサイトに変更を加えないため影響なし | ✅ |
| VII. 多言語の一貫性 | 記事詳細と言語切り替えを3言語でテストする。トップ・一覧・タグは現行サイトに日本語版しかないため日本語だけ（下の「spec との食い違いと対応」） | ✅（spec を修正済み） |
| VIII. 無理なく続けられる進め方 | テストの書き方・固定ページの差し替え・外部ライブラリのスタブの直し方・様子見の終わりの確かめ方・ブランチ保護の設定手順を `docs/e2e-testing.md` に残す（contracts/ci-workflow.md） | ✅ |
| 開発の進め方: AI エージェントによるレビュー | plan の後に agy のレビューを行う（`reviews/02-plan.md`） | ✅（実施予定） |

**設計後の再確認（Phase 1 の後）**: 上の判定は変わらない。外部への通信の遮断に伴うスタブ（R6）は、テスト側だけの仕組みで、サイトには影響しない。

## spec との食い違いと対応

- spec FR-008 と User Story 3 は「トップ、記事一覧、記事詳細、タグページが、日本語・英語・中国語でそれぞれ表示されること」を求めている
- 確認した事実: 現行サイトで英語・中国語があるのは記事詳細だけで、トップ・記事一覧・タグページは日本語版しかない（R4）
- 2026-12-21 にユーザーの了承を得て、spec（FR-008、FR-010、User Story 3、Assumptions、Clarifications）を次のとおり直した
  - トップ・記事一覧・タグページ: 日本語版だけをテストする
  - 記事詳細: 3言語でテストする（変更なし）
  - ナビゲーション: 日本語・英語・中国語の記事ページから確かめる（リンク先はどの言語でも同じ）
  - 英語版・中国語版のトップなどをデザイン刷新で作るときは、その機能でテストを加える（原則VII）

## 後に続く作業（この機能の範囲外）

- 既存の3つのワークフローが PR を作るときのトークンを GitHub App などに替える（`main` を必須チェックにする前提。管理者の作業を含む）
- コードの lint（`deno lint`）の導入（constitution v1.2.0 の TODO）
- `/en/blogs/2024/12/02/RLogin_introduction/` の言語切り替えが出ない不具合の修正
- （必要なら）刷新を `main` に出すときに、公開済みのサイトへ CI から実行する手動実行（`workflow_dispatch`）を加える

## Project Structure

### Documentation (this feature)

```text
specs/001-playwright-test-env/
├── spec.md
├── plan.md              # この文書
├── research.md          # Phase 0
├── data-model.md        # Phase 1
├── quickstart.md        # Phase 1
├── contracts/
│   ├── commands.md      # テストを実行するコマンドの約束
│   └── ci-workflow.md   # 自動実行の約束
├── checklists/
│   └── requirements.md
├── reviews/             # agy レビューの記録
└── tasks.md             # /speckit-tasks で作る
```

### Source Code (repository root)

```text
e2e/                              # 新規。テスト一式（Node.js の世界はここに閉じる）
├── package.json                  # @playwright/test、npm scripts
├── package-lock.json
├── playwright.config.ts          # プロジェクト（desktop/mobile）、webServer、BASE_URL、リトライ、記録、レポーター
├── data/
│   └── fixed-pages.ts            # 固定ページの定義（data-model.md）
├── fixtures/
│   └── test.ts                   # 共通フィクスチャ: 外部通信の遮断、スタブ、ページ表示の基準、外部へのページ移動の検出
└── tests/
    ├── pages.spec.ts             # FR-008
    ├── lang-switch.spec.ts       # FR-009
    ├── navigation.spec.ts        # FR-010（ナビゲーション）
    └── feed.spec.ts              # FR-010（RSS）、FR-017（/feed/ の転送）

.github/workflows/e2e.yml         # 新規。自動実行（contracts/ci-workflow.md）
docs/e2e-testing.md               # 新規。日本語の手順書（FR-013。書く内容は上の原則VIIIの行を参照）
deno.json                         # 変更。tasks に e2e、e2e:test を追加（ビルドの設定は変えない）
.gitignore                        # 変更。e2e/test-results/、e2e/playwright-report/ を追加（node_modules は既存の指定で除外済み）
README.md                         # 変更。手順書へのリンクを追加
```

**Structure Decision**: 既存のサイトのソース（`src/`、`lume/`、`_config.ts`）には手を入れない。テスト一式は `e2e/` に閉じ込め、
Node.js の依存がリポジトリ直下や Deno・Netlify に影響しないようにする（R1）。`deno fmt` の対象（`deno.json` の `fmt.include`）に
`e2e/` は含まれないため、既存の整形の結果も変わらない。

**ブランチについて**: `.gitignore`・`README.md`・`docs/e2e-testing.md`・`deno.json` の変更は、この機能のためのものなので、この機能のブランチでコミットする
（constitution や相互レビューの手順書のような、機能に関係なくプロジェクト全体の決まりを変えるものではない）。

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Node.js と `@playwright/test` を追加する（原則III: 既存スタックの外） | 原則IVで Playwright が決まっており、Playwright のテストランナーが公式に対応するのは Node.js だけ。リトライ・不安定なテストの判定・トレース・HTML レポートを標準で使える | Deno で `npm:@playwright/test` を動かすのは公式の対応外。`npm:playwright` と `deno test` の組み合わせは、FR-004・FR-018 に必要な機能を自作することになる（R1） |
| 外部ライブラリのスタブ（R6） | 外部への通信を遮断すると、ページ内のスクリプトが呼ぶ `algoliasearchNetlify`・`ClipboardJS` が未定義のエラーになる | CDN だけ許すと外部の状態に結果が左右される（FR-012）。エラーを無視すると、サイト自体のエラーも見逃す |
