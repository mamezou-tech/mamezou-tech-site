---
title: OpenSSF Scorecardを活用したセキュリティ運用の改善：スコアの見方と実践例
author: masato-ubata
date: 2026-12-08
tags: [advent2026, Security, openssf, GitHub, oss]
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
---

これは[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/)第8日目の記事です。

## はじめに

OSSを公開すると、ソースコードだけでなく、変更レビュー、依存関係管理、脆弱性の報告手順などの開発・運用プロセスも利用者から見えるようになります。  
この記事ではOSSを題材に、OpenSSF Scorecardをセキュリティ運用の改善に活用する方法を、スコアの見方や実践例とともに紹介します。  

本記事ではScorecard v5.6.0を使用します。

**今回の計測対象と結果**
* [計測に使用したツール（matrix-renderer）](https://github.com/ubata-mamezou/matrix-renderer)（YAMLからマトリクス画像を生成するOSS）
* [npm](https://www.npmjs.com/package/matrix-renderer)
* [スコア計測結果](https://scorecard.dev/viewer/?uri=github.com/ubata-mamezou/matrix-renderer)
* [スコア計測結果の変遷](https://ubata-mamezou.github.io/matrix-renderer/scorecard/)

## OpenSSF Scorecardとは

OpenSSFはOSSのセキュリティ向上を推進する組織です。  
Scorecardはそのプロジェクトの1つで、リポジトリ設定や開発/運用プロセスを複数の観点で確認し、セキュリティ上の取り組みを評価します。  

Scorecardはブランチ保護、レビュー、依存関係の固定、セキュリティポリシーなど、プロジェクトの開発/運用プロセスを確認します。  
脆弱性スキャンやテストの代替ではなく、必要に応じて併用するものです。

各チェックは自動検出のヒューリスティックであり、誤検知や検出漏れがあります。スコアだけで安全性を判断せず、判定理由と実際の運用を確認してください。チェック内容やスコアの計算方法もバージョンによって変わります。  

## 類似するツールとの違い

| 仕組み | 主に確認すること | Scorecardとの違い |
|---|---|---|
| OpenSSF Scorecard | リポジトリ設定、開発/運用プロセス | プロジェクトのセキュリティ上の取り組みを複数項目で評価する |
| CodeQLなどのコード解析 | ソースコードに含まれる脆弱性につながるパターン | コード自体を解析するもので、レビューやブランチ保護の運用は評価しない |
| 依存関係スキャン | 依存パッケージの脆弱性や更新状況 | パッケージ単位のリスクを調べるもので、リポジトリ全体の運用評価とは異なる |

これらは競合ではなく、確認対象が異なる補完関係にあります。  
Scorecardのスコアが高くても、ソースコードや依存関係に脆弱性がないことの証明にはなりません。  

## 適用から改善の流れ

1. 対象リポジトリを決める  
2. Scorecardのスコア計測  
   GitHub Actionsでスコア計測、スコアアップロードします。

   :::info  
   Scorecard CLIでも計測できますが[公式READMEの動作環境](https://github.com/ossf/scorecard/blob/v5.6.0/README.md#prerequisites)ではWindowsで問題が起きる可能性が案内されています。  
   Windows環境ではGitHub Actionsの利用を検討してください。  
   :::
3. スコアの確認  
   公開したスコアは`https://scorecard.dev/viewer/?uri=github.com/{オーナー名}/{リポジトリ名}`で確認できます。
   重みが高くスコアの低い部分から理由を確認します。  

   :::info  
   各チェックは0〜10点です。  
   総合スコアは単純平均ではなく、リスク区分に応じた重み付き平均です（Critical: 10、High: 7.5、Medium: 5、Low: 2.5）。  
   同じ総合点でも内訳は異なるため、合計点だけでなく個別の指摘を確認します。  
   :::
4. 対応方法の検討  
   対応方針を決定し、対処します。  
   対応不可能なものは無理やり対応せず、受容します。  
   対応後、再計測し、徐々にセキュリティ運用を改善します。  

## 計測結果の出力形式

SARIF（Static Analysis Results Interchange Format）は、静的解析ツールの結果を交換するためのJSONベースの[標準形式](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html)です。  
Scorecardの検出結果をGitHub Code Scanningへ取り込む場合に使用します。

[Scorecard GitHub Action v2.5.0](https://github.com/ossf/scorecard-action/blob/v2.5.0/README.md#inputs)では、`results_format` に次の3形式を指定できます。

* `sarif`: GitHub Code Scanningなどに取り込むための形式。
* `json`: 計測結果をJSONとして保存する形式。
* `intoto`: JSONの計測結果をin-totoの証明ステートメントで包む形式。

:::info
[Scorecard CLI v5.6.0](https://github.com/ossf/scorecard/blob/v5.6.0/README.md#formatting-results)の `--format` で指定できる形式は、テキスト（`default`）と `json` です。  
CLIとActionで対応形式が異なる点に注意してください。
:::

## 利用シーン

* OSSの報告手続きや変更管理などの基本的なセキュリティ運用を点検したいとき。
* 利用者にリポジトリの運用状況を示し、改善の優先順位を決めたいとき。
* 定期的な計測をCIに組み込み、設定変更後の状態を追跡したいとき。

## 評価項目、評価対象および対応方法

以下はScorecard v5.6.0の評価項目です。  
リスクは同バージョンで定義された区分です。  

評価項目の説明、検出範囲、スコア基準は変わります。
また、一部の項目はGitHub上の情報や特定のツール・ファイルを前提に検出するため、実際に対策していても低く出ることがあります。

| 評価項目（リスク） | 評価対象 | スコアを上げるための対応方法 |
|---|---|---|
| Binary-Artifacts（High） | ソースリポジトリ内に実行形式の生成物が含まれていないか | アーティファクトとソースを分け、不要な生成バイナリをリポジトリに含まず、ソースから再ビルドできるようにする |
| Branch-Protection（High） | 既定ブランチ・リリースブランチの保護 | force push、削除を制限し、可能な範囲でPR、レビュー、必須CIチェックを設定する。管理者権限やBypassも確認する。 |
| CI-Tests（Low） | PRのマージ前にテストが実行され、成功しているか | テストをCIに組み込み、PRで実行する。 |
| CII-Best-Practices（Low） | OpenSSF Best Practices Badgeの取得状況 | バッジ取得がプロジェクトに有益なら、要件を確認して申請する。 |
| Code-Review（High） | 最近の変更に人間によるレビューがあるか | PRで人がレビューと承認を行う。AIを含むbotのレビューはカウントされない。1人開発では継続的に高い評価を得るのは難しい。 |
| Contributors（Low） | 最近の変更に複数組織の貢献者がいるか | GitHubプロフィールのCompany情報などから判定する。最高評価には、直近30コミット内で各5コミット以上ある貢献者が3社以上必要。実際の共同開発やコミュニティ参加を促す。 |
| Dangerous-Workflow（Critical） | GitHub Actionsに未信頼コードの危険なcheckoutやスクリプトインジェクションがないか | `pull_request_target`などで未信頼コードを権限付き実行環境に持ち込まない。イベント入力をシェル文字列へ直接埋め込まず、権限と秘密情報の露出を最小化する。 |
| Dependency-Update-Tool（High） | DependabotまたはRenovateの設定が検出できるか | 更新ツールを設定し、作成された更新PRを継続的に確認・処理する。Scorecardの判定はツールの設定有無が中心のため、PRが適切に運用されているかは別途確認する。 |
| Fuzzing（Medium） | OSS-Fuzz、ClusterFuzzLite、対応するファジング／プロパティベーステストがあるか | 入力パーサーなどリスクの高い箇所から検討する。v5.6.0はJavaScript/TypeScriptの`fast-check`など対応する仕組みに限り検出する。 |
| License（Low） | 利用条件を示すライセンスが宣言されているか | プロジェクトに適したライセンスを選び、認識される形式のLICENSEファイルをリポジトリ直下に置く。 |
| Maintained（High） | リポジトリの継続的な保守活動があるか | Issue対応、依存更新、必要な修正を継続する。作成後90日未満は保守状況を評価できない。 |
| Packaging（Medium） | パッケージをCI/CDから公開しているか | npmなどのレジストリへのリリースを自動化する。 |
| Pinned-Dependencies（Medium） | ビルド・リリースに使う依存関係が固定されているか | GitHub Actionsは完全なコミットSHA、コンテナーはdigestで固定し、アプリ依存はlockfileを管理する。更新ツールも併用して古い固定バージョンを放置しない。 |
| SAST（Medium） | CodeQLなどの静的解析を利用しているか | CodeQLなどをCIに組み込み、PRや定期実行で結果を確認する。 |
| Security-Policy（Medium） | 脆弱性の報告方法や開示方針を示すポリシーがあるか | ルートに `SECURITY.md` を置き、安全な報告先、対象バージョン、対応方針や目安を記載する。記載した報告経路が実際に使えるかも確認する。 |
| Signed-Releases（High） | 公開リリースの署名や来歴情報があるか | Scorecardが認識する署名ファイルやprovenanceをリリースに添付する。v5.6.0では署名ファイルの検出で8点、`*.intoto.jsonl`形式のprovenanceの検出で10点。このチェックは署名の正当性自体を検証しない。 |
| Token-Permissions（High） | GitHub Actionsのトークン権限が最小化されているか | Workflowのトップレベルで権限を制限し、必要な書き込み権限だけジョブ単位で付与する。`write-all`を避け、Workflowごとの権限を適正化する。 |
| Vulnerabilities（High） | OSVを使ってプロジェクトや依存関係の脆弱性を確認する | 該当するコードや依存を修正し、修正不能なら影響と代替策を評価する。例外扱いにする場合も理由を明記し、安易に無視しない。 |
| SBOM（Medium） | ソフトウェア部品表を作成・配布しているか | CycloneDXやSPDX形式のSBOMを生成し、可能ならリリース成果物とともに公開する。v5.6.0のREADMEにあるデフォルトチェック一覧には含まれないため、必要に応じて個別に扱う。 |
| Webhooks（Critical、実験的） | リポジトリWebhookの送信元を認証するトークンが設定されているか | Webhookを利用する場合は受信側で署名/secretを検証し、secretを安全に管理する。対象Webhookがない場合や結果を取得できない場合は、適用可否を確認する。 |

**Branch-Protection**  
[公式説明](https://github.com/ossf/scorecard/blob/v5.6.0/docs/checks.md#branch-protection)
* ブランチ保護ルールの設定
  * 不要なBypass設定を削除し、管理者にも保護ルールを適用する
  * ✅ Block deletions
  * ✅ Block force pushes
  * ✅ Require a pull request before merging
    * Required approvals: 2
    * ✅ Dismiss stale pull request approvals when new commits are pushed
    * ✅ Require review from Code Owners
    * ✅ Require approval of the most recent reviewable push
  * ✅ Require status checks to pass
    * ✅Require branches to be up to date before merging
    * Required Status checks: CIジョブ名を最低1つ設定（例: buildや**test**）
* コードオーナーの設定
  * コードオーナーのレビューを必須にするため、`.github/CODEOWNERS`の定義が必要です。
    ```
    * @github-username
    ```

**CI-Tests**  

直近約30コミットのGitHub Checks/Statusesを調べ`name`属性に含まれる文言をもとに成功した実行を伝えます。  
ツールやジョブ名を検出できない場合もあるため、低スコアがテスト未実施を意味するとは限りません。  

今回、CIでテストを実行しているにもかかわらず、計測のたびにスコアが下がりました。  
テストを実行するジョブの名前に`test`が含まれていなかったため、`name`属性を`Build, Test and Verify`に変更したところ、スコアが出始めました。  
これは`name`に`test`を含めたことで、ScorecardがCIの実行をテストとして検出できるようになったためです。

:::info  
**name属性に含む必要がある文言**  

`appveyor`、`buildkite`、`circleci`、`e2e`、`github-actions`、`jenkins`、`mergeable`、`test`、`travis-ci`、`woodpecker`  
:::

**Fuzzing**  
[Fuzzingテスト例](https://github.com/ubata-mamezou/matrix-renderer/blob/main/test/fuzz.test.js)

**Maintained**  
GitHubリポジトリの作成から90日以内だと保守状況を評価されません。  
今回の計測時はこの条件に該当しているため0評価のままでした。  

**Pinned-Dependencies**  
ActionをSHA指定して依存関係を固定します。

**Signed-Releases**  
対象のnpmアーカイブをsubjectとしてSLSA provenanceを生成し、Sigstore bundleとして保存します。bundleを検証した後、npmアーカイブと一緒にGitHub Releaseのアセットとして添付します。  
コード全体は[こちら](https://github.com/ubata-mamezou/matrix-renderer/blob/main/.github/workflows/publish.yaml)を参照してください。

```yaml
  # 関連ステップのみ掲載

      # 対象のnpmアーカイブに対するSLSA provenanceを生成し、GitHub Attestationsへ登録する
      # OIDC identityにより、どのworkflow実行がこの成果物を作ったか検証できる
      - name: Attest npm package provenance
        id: attest
        uses: actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4
        with:
          # npm packで作成したtarballそのものをprovenanceのsubjectにする
          subject-path: ${{ steps.package.outputs.path }}

      # 署名済みprovenance bundleを検証してからRelease添付用の名前でコピーする
      - name: Verify attestation and prepare release assets
        id: release-assets
        env:
          PACKAGE_PATH: ${{ steps.package.outputs.path }}
          BUNDLE_SOURCE: ${{ steps.attest.outputs.bundle-path }}
        run: |
          set -euo pipefail
          BUNDLE_PATH="${PACKAGE_PATH}.sigstore.json"
          # bundle内のsubjectがこのtarballと一致し、指定repoのpublish.yamlが署名したことを検証する
          gh attestation verify "$PACKAGE_PATH" \
            --bundle "$BUNDLE_SOURCE" \
            --repo "$GITHUB_REPOSITORY" \
            --signer-workflow "github.com/$GITHUB_REPOSITORY/.github/workflows/publish.yaml"
          # 検証済みbundleをReleaseへ添付し、次のstepで使うパスを出力する
          cp "$BUNDLE_SOURCE" "$BUNDLE_PATH"
          echo "bundle_path=$BUNDLE_PATH" >> "$GITHUB_OUTPUT"

      # --generate-notesは.github/release.ymlのカテゴリ設定を使い、前回release以降のPRを列挙する
      # 既存Releaseではノートを作り直さず、パッケージとbundleだけを置き換える
      - name: Publish GitHub release assets
        env:
          GH_TOKEN: ${{ github.token }}
          PACKAGE_PATH: ${{ steps.package.outputs.path }}
          BUNDLE_PATH: ${{ steps.release-assets.outputs.bundle_path }}
          VERSION: ${{ needs.version.outputs.version }}
          TARGET_SHA: ${{ github.sha }}
        run: |
          set -euo pipefail
          TAG="v${VERSION}"
          if ! gh release view "$TAG" >/dev/null 2>&1; then
            gh release create "$TAG" "$PACKAGE_PATH" "$BUNDLE_PATH" \
              --target "$TARGET_SHA" \
              --title "$TAG" \
              --generate-notes
          else
            gh release upload "$TAG" "$PACKAGE_PATH" "$BUNDLE_PATH" --clobber
          fi
```

:::info

このワークフローが添付する`.sigstore.json`はSLSA provenanceを含む署名済みSigstore bundleです。  
Scorecard v5.6.0はこれを署名ファイルとして検出し、provenanceとしては認識しないため実測結果は8点です。  
同バージョンでprovenanceとして検出され満点の10点になるのは`*.intoto.jsonl`形式です。  
なお、このチェックは添付ファイルの署名を検証しません。  

:::

**Token-Permissions**  

権限の最小化: `permissions: {}`で既定権限を無効にして、ジョブに必要な権限を付与することで対策できます。

## GitHub Actionsでスコア計測

Scorecard v5.6.0を使い、GitHub ActionsからSARIF形式の結果を公開するワークフロー例は下記の通りです。  
Scorecard Action v2.5.0の公式READMEでサポートされているトリガーは`push`と`schedule`です。  
実際の計測処理は[こちら](https://github.com/ubata-mamezou/matrix-renderer/blob/main/.github/workflows/_scorecard.yaml)を参照してください。

```yaml
name: Scorecard supply-chain security
on:
  schedule:
    - cron: '0 0 * * 0'
  push:
    branches: [ "main" ]

permissions: {}

jobs:
  analysis:
    name: Scorecard analysis
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
      security-events: write
    steps:
      - name: Checkout code
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      # スコア計測
      - name: Run analysis
        uses: ossf/scorecard-action@fa7117db83c52d787ae5a89f350999701505d78e # v2.5.0
        with:
          results_file: results.sarif
          results_format: sarif
          # 計測結果の公開
          publish_results: true

      # 計測結果のアップロード
      - name: Save results for inspection
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          name: scorecard-results
          path: results.sarif
          # 保存期間（日）
          retention-days: 5

      # (Appendix)Code Scanningへ計測結果を登録
      - name: Upload to code-scanning
        uses: github/codeql-action/upload-sarif@9b3254085494b55a0f7c4c2b3d2d52cc712ce370 # v4.39.1
        with:
          sarif_file: results.sarif
```

:::info  
* 公開結果の登録には`id-token: write`が必要です。  
* Code Scanningへの登録には`security-events: write`が必要です。
:::

## 計測結果

公開レポートを2026-12-01に確認した時点の結果です（Scorecard v5.6.0）。  
改善前後を比較できる期間は短いため、スコアの変化を設定変更だけの効果とは断定せず、判定理由と合わせて見ています。

| 項目 | 2026-11-27〜2026-12-01の変化 | 2026-12-01時点 | 判定理由・補足 |
|---|---:|---:|---|
| 総合スコア | — | 7.7 | 重み付き平均 |
| Branch-Protection | 4 → 9 | 9 | 保護設定を強化。管理者にも設定を適用する項目が無効のため10点には未達 |
| CI-Tests | 4 → 5 | 5 | 直近8件のマージ済みPRのうち4件でCIテストを検出 |
| Code-Review | — | 0 | 直近30件の変更で承認済みのものを検出できず |
| Contributors | — | 0 | 貢献した企業・組織を検出できず |
| Maintained | — | 0 | リポジトリ作成から90日未満のため評価対象外 |
| Signed-Releases | — | 8 | `.sigstore.json`を署名ファイルとして検出。provenanceは未検出 |

Code-Reviewは0点ですが、スコアのために形式的な対応はせず、実質的なレビューを得られない現状を受容しました。

**OpenSSF Scorecard Report**

![OpenSSF Scorecard Report](/img/blogs/2026/1208_leveraging-openssf-to-enhance-sec-ops/openssf-scorecard-report.png)

**OpenSSF Scorecard 変遷レポート**  

結果の変遷が見たくて自分で作った日次計測レポートのイメージです。

![OpenSSF Scorecard Report(custom)](/img/blogs/2026/1208_leveraging-openssf-to-enhance-sec-ops/openssf-scorecard-report_custom.png)

## まとめ

OpenSSF Scorecardは、スコア自体を目標にするのではなく、セキュリティ運用を点検し、対策する項目と受容する項目を判断するための指針として活用できます。  
個人開発では改善が難しい項目や日数の経過を待つ必要がある項目もあります。  
判定理由を確認してプロジェクトの実態に合った判断し、定期的な再計測を運用の見直しに活かしましょう。

## 参考資料

* [OpenSSF Scorecard](https://github.com/ossf/scorecard)
  * [チェック項目と対処方法](https://github.com/ossf/scorecard/blob/v5.6.0/docs/checks.md)
  * [FAQ](https://github.com/ossf/scorecard/blob/v5.6.0/docs/faq.md)
  * [初心者向けチェックガイド](https://github.com/ossf/scorecard/blob/v5.6.0/docs/beginner-checks.md)
* [OpenSSF Scorecard GitHub Action v2.5.0](https://github.com/ossf/scorecard-action/blob/v2.5.0/README.md)
* [GitHub Artifact Attestations: ビルドのprovenanceを示す](https://docs.github.com/en/actions/security-for-github-actions/using-artifact-attestations/using-artifact-attestations-to-establish-provenance-for-builds)
* [actions/attest v4](https://github.com/actions/attest/tree/v4)
* [OpenSSF Best Practices](https://www.bestpractices.dev/)
