---
title: VS Code 拡張を Cursor 等の IDE 向けに Open VSX Registry にも公開する GitHub Actions ワークフローとハマりポイント
author: masahiro-kondo
date: 2026-11-30
tags: [vscode, GitHub Actions, CI/CD]
image: true
---

## はじめに

先日自作の VS Code 拡張 changelog-support をバージョンアップした時に、Open VSX Registry でも公開してよという issue が登録されてました。

@[og](/blogs/2026/10/23/update-my-vscode-extension-after-3years/)

@[og](https://github.com/kondoumh/changelog-support/issues/34)

Visual Studio Marketplace があるのになぜ別のレジストリが必要なんだろうと思って、Gemini に聞いてみたら、

> Microsoft が運営する本家の Visual Studio Marketplace の利用規約（Terms of Use）では、「Marketplace からダウンロードできる拡張機能は、Microsoft 公式の製品（Visual Studio Code、Visual Studio、GitHub Codespaces など）でのみ使用できる」 と明記されています。
> そのため、サードパーティ製のフォーク（Cursor、Windsurf、VSCodium、Eclipse Theia など）が独自ビルドのバイナリから本家 Marketplace の API を叩いて拡張機能を直接ダウンロード・配布する行為は規約違反になります。

とのことでした。つまり、

- 本家 VS Code ユーザー → Visual Studio Marketplace からインストール
- Cursor / Windsurf / VSCodium などの VS Code フォーク系ユーザー → ライセンスと技術的制限により本家へ接続できないため、Open VSX Registry からインストール 

という棲み分けになるようです。筆者も昔 Eclipse Che とか Gitpod を使ってたことがありますが、Open VSX Registry は記憶にありませんでした。

| カテゴリ | 代表的なエディタ・環境 | 参照するレジストリ |
|:----|:----|:----|
| 本家 Microsoft 製品 | VS Code / GitHub Codespaces | Visual Studio Marketplace |
| AI 搭載フォーク系 IDE | Cursor / Windsurf / Trae | Open VSX Registry（＋独自キャッシュ） |
| OSS・プライバシー重視系 | VSCodium / Eclipse Theia | Open VSX Registry |
| クラウド・ブラウザ IDE | Google Cloud Workstations / Firebase Studio / Gitpod / code-server | Open VSX Registry |

ということで、changelog-support のリリース時には、Visual Studio Marketplace と Open VSX Registry の両方に publish する ワークフローを GitHub Actions で構築することにしました。

## ワークフローの構成

Visual Studio Marketplace への publish には @vscode/vsce、Open VSX Registry への publish には ovsx というコマンドが提供されています。

以下のように、ジョブを3つに分けました。

- 拡張のパッケージビルド
- Visual Studio Marketplace への publish
- Open VSX Registry への publish

```mermaid
flowchart LR
    job1["パッケージビルド"]
    
    subgraph 並行実行
        direction TB
        job2["Visual Studio Marketplace へ公開"]
        job3["Open VSX Registry へ公開"]
    end

    job1 --> job2
    job1 --> job3

```

単独のジョブで直列のステップにしなかった理由は後述します。

以下が、作成したワークフローの全量です。

```yaml:publish-extension.yml
name: Publish extension

on:
  push:
    tags:
      - "v*"
  workflow_dispatch:

jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      vsix_name: ${{ steps.package.outputs.vsix_name }}
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Verify tag and package version match
        if: startsWith(github.ref, 'refs/tags/v')
        run: |
          TAG_VERSION="${GITHUB_REF_NAME#v}"
          PACKAGE_VERSION="$(node -p "require('./package.json').version")"
          if [ "$TAG_VERSION" != "$PACKAGE_VERSION" ]; then
            echo "Tag version ($TAG_VERSION) does not match package.json version ($PACKAGE_VERSION)."
            exit 1
          fi

      - name: Package VSIX
        id: package
        run: |
          PACKAGE_VERSION="$(node -p "require('./package.json').version")"
          VSIX_NAME="changelog-support-${PACKAGE_VERSION}.vsix"
          npx @vscode/vsce package --no-yarn
          echo "vsix_name=$VSIX_NAME" >> "$GITHUB_OUTPUT"

      - name: Upload VSIX artifact
        uses: actions/upload-artifact@v4
        with:
          name: extension-vsix
          path: ${{ steps.package.outputs.vsix_name }}
          if-no-files-found: error

  publish-marketplace:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Download VSIX artifact
        uses: actions/download-artifact@v4
        with:
          name: extension-vsix

      - name: Publish to VS Code Marketplace
        run: npx @vscode/vsce publish --pat "$VSCE_PAT" --packagePath "${VSIX_NAME}"
        env:
          VSCE_PAT: ${{ secrets.VSCE_PAT }}
          VSIX_NAME: ${{ needs.build.outputs.vsix_name }}

  publish-open-vsx:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Download VSIX artifact
        uses: actions/download-artifact@v4
        with:
          name: extension-vsix

      - name: Publish to Open VSX Registry
        run: npx ovsx publish "${VSIX_NAME}" -p "$OVSX_PAT"
        env:
          OVSX_PAT: ${{ secrets.OVSX_PAT }}
          VSIX_NAME: ${{ needs.build.outputs.vsix_name }}
```

### ワークフローの流れ

- ビルドジョブ
  - トリガー: `v*` タグプッシュ (および手動 workflow_dispatch)
  - 依存関係をインストール
  - タグのバージョンが package.json のバージョンと一致することを確認
  - パッケージをビルド
  - ビルドしたパッケージを Artifact としてアップロード
- Visual Studio Marketplace への公開
  - Artifact をダウンロード
  - Secret の VSCE_PAT に格納された PAT を使用して vsce コマンドで publish
- Open VSX Registry への公開
  - Artifact をダウンロード
  - Secret の OVSX_PAT に格納された PAT を使用して ovsx コマンドで publish

### ワークフロー実装のポイント
#### ジョブ分離によるリラン耐性 (冪等性の確保)
単独ジョブで直列に vsce publish と ovsx publish を実行する構成だと、片方が成功して片方がタイムアウトやトークン期限切れで失敗した場合、リランすると成功した側で「すでに同じバージョンが存在する」というエラーが発生し、タグを打ち直す羽目になります。build で VSIX をアーティファクト化し、publish-marketplace と publish-open-vsx を独立した並列ジョブに分けているため、失敗した側のジョブだけをピンポイントで「Re-run failed jobs」できます。

#### タグと package.json のバージョン整合性チェック
`Verify tag and package version match` ステップで、`v*` タグのバージョンと package.json の version が食い違っていたら即座に落とすガードを入れています。これによりタグ名とバージョンが食い違う事故を防いでいます。

#### 単一アーティファクト（VSIX）の共有
両方のレジストリに対して同じビルド済みの .vsix ファイルを配っているため、「Marketplace 版と Open VSX 版でビルド環境やパッケージ内容が微妙に違う」という事態が発生しない構造になっています。

## OpenVSX Registry への publisher 登録の流れ
さて、ワークフローを先に作ってしまいましたが、ハマりがちなのは Open VSX Registry の アカウント作成や publisher 認定です。すでに認定されている場合はいいのですが、筆者は初めてなので何回かつまづきました。大まかな流れは以下のようになります。

- Open VSX に GitHub でログイン
- Open VSX の Profile から Log in with Eclipse
  - (アカウントがない場合) Eclipse Foundation にアカウント作成
- 表示された Publisher Agreement に同意
- Open VSX Registry に publisher の namespace を作成
- 公開に使用する PAT を新規発行
- namespace の所有者である claim を Open VSX Registry の issue で申請
  - エビデンスとして、GitHub リポジトリや Visual Studio Marketplace のページを提出します
- 申請が承認されたら、拡張を namespace に公開

:::info
namespace が承認されない状態でも、ovsx コマンドで公開処理を実行できます。この場合、Registry でユーザーから見えるようになるのは、namespace が承認されてからになります。
:::

## 筆者がハマった点
**PAT を発行しようとすると、GitHub でログインしているのに GitHub ユーザーが Eclipse Foundation に登録されていないと怒られる**

Eclipse Foundation の Profile に GitHub User を登録する必要がありました。以下のようになっていれば🙆。

![Eclipse Foundation profile page](/img/blogs/2026/1130_publish-vscode-extensions-to-openvsx-registry/eclipse-foundation-profile.png)

**namespace を作らずに VSIX を publish しようとしたので、namespace がないエラーが発生**

拡張を登録するために publisher の namespace は必須です。拡張の公開 URL は以下のようになります。

`https://open-vsx.org/extension/<publisher-namespace>/<extension-name>`

**ジョブは成功したが、拡張のページが作られておらず、検索でも出てこない**

namespace が verify されていない状態でした。

![Eclipse Foundation profile page](/img/blogs/2026/1130_publish-vscode-extensions-to-openvsx-registry/namespace-not-verified1.png)

以下のように、拡張の実体はあるのですが、公開されていない状態になっていました。

![Eclipse Foundation profile page](/img/blogs/2026/1130_publish-vscode-extensions-to-openvsx-registry/namespace-not-verified12.png)

namespace の verify は公開に必須でした。GitHub Actions の Marketplace のような verified publisher でなくても公開できるものではありません。

筆者が申請した issue は以下です。
- [Claiming namespace `kondoumh` · Issue #16435 · EclipseFdn/open-vsx.org](https://github.com/EclipseFdn/open-vsx.org/issues/16435)

エビデンスとして以下を提示しました。

```markdown
- GitHub repository: https://github.com/kondoumh/changelog-support
- package.json publisher: kondoumh
- repository metadata: https://github.com/kondoumh/changelog-support/blob/master/package.json
- Marketplace extension: https://marketplace.visualstudio.com/items?itemName=kondoumh.changelog-support
- GitHub account: https://github.com/kondoumh
```

申請して、次の日の朝に承認されており、ちゃんと公開ページができていました。

[kondoumh.changelog-support | Open VSX Registry](https://open-vsx.org/extension/kondoumh/changelog-support)

めでたしめでたし。

:::column: もうちょっと UX をなんとか
Open VSX Registry という崇高なプロジェクトをディスるのは不本意ですが、もうちょっと登録の UX 改善していただけると、登録のハードルも下がって開発者も利用者も幸せになると思うのですが。。
:::

## さいごに
以上自作 VS Code 拡張を Visual Studio Marketplace と Open VSX Registry 両方に GitHub Actions ワークフローで公開するようにした話でした。ほとんどダウンロードされていない拡張をマルチレジストリ展開して手厚い CI/CD サポートを実装するというのも微妙な感じしますが、バージョンアップは楽になりますし、kondoumh という publisher から第2弾、第3弾の拡張を公開していける下地ができたと思うことにします。
