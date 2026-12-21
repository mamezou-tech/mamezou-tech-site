# Quickstart: Playwright による自動テスト環境の確認手順

この機能ができあがったことを確かめる手順。コマンドの約束は [contracts/commands.md](./contracts/commands.md)、
自動実行の約束は [contracts/ci-workflow.md](./contracts/ci-workflow.md) を参照。

## 準備（初回だけ）

1. Deno 2.x と Node.js 22 以上を用意する
2. `e2e/` で依存をインストールし、Chromium を準備する

   ```sh
   cd e2e
   npm ci
   npx playwright install chromium
   cd ..
   ```

## 確認1: 手元でビルドからテストまで（User Story 1、SC-001、SC-003）

```sh
deno task e2e
```

**期待する結果**: ビルドのあと、すべてのテストが `desktop` と `mobile` の両方で成功し、件数が表示される。15 分以内に終わる。

## 確認2: テストだけを実行（User Story 1 シナリオ4、SC-001）

```sh
deno task e2e:test
```

**期待する結果**: ビルドをせずにテストが実行され、5 分以内に終わる。

## 確認3: 壊したときに失敗する（User Story 1 シナリオ2・3、SC-004）

1. `deno task build` のあと、`public/` の中で次のどれかを行う（`public/` は git の管理外なので、元に戻すときはビルドし直す）
   - 固定ページの1つ（例: `public/tags/aws/index.html`）を消す
   - 記事詳細の HTML の本文を空にする
   - `public/css/style.css` を消す
2. `deno task e2e:test` を実行する

**期待する結果**: 該当するテストが失敗し、対象ページ・期待した内容・実際の内容が表示される。
`e2e/test-results/` にスクリーンショットとトレースが残る。`npx playwright show-report`（`e2e/` で実行）で HTML レポートを開ける。

## 確認4: 安定していること（SC-005）

```sh
deno task build
for i in $(seq 1 10); do deno task e2e:test || echo "run $i failed"; done
```

**期待する結果**: 10 回とも同じ結果（すべて成功）になる。

## 確認5: 公開済みのサイトに実行（User Story 4）

```sh
# macOS・Linux・WSL
BASE_URL=https://developer.mamezou-tech.com deno task e2e:test
```

```powershell
# Windows（PowerShell）
$env:BASE_URL="https://developer.mamezou-tech.com"; deno task e2e:test
```

**期待する結果**: サーバーを起動せずにテストが実行される。`/feed/` のテスト（200 で `/feed/feed.xml` と同じ XML が返る）も実行され、成功する。

## 確認6: プルリクエストでの自動実行（User Story 2、SC-002）

1. テストが成功する変更で、`feature/renew-desgin-2026` に向けた PR を作る
2. テストが失敗する変更（例: `e2e/data/fixed-pages.ts` のトップのパスを存在しないものに変える）で、もう1つ PR を作る

**期待する結果**:

- どちらの PR にも `e2e` のチェックが表示され、20 分以内に結果が出る
- 失敗した PR では、ジョブの要約に失敗したテストが表示され、アーティファクト `playwright-report` をダウンロードできる
- 様子見の期間中は、失敗した PR もマージは止まらない

## 確認7: 新しいテストの追加（User Story 5、SC-006）

この機能の作業に関わっていないメンバーに、`docs/e2e-testing.md` だけを見てもらい、新しいページのテストを1つ追加して、
手元（`deno task e2e:test`）と PR の自動実行の両方で成功させてもらう。

**期待する結果**: 30 分以内に終わる。
