---
title: 利用 OpenSSF Scorecard 改进安全运营：评分解读与实践示例
author: masato-ubata
date: 2026-12-08T00:00:00.000Z
tags:
  - advent2026
  - Security
  - openssf
  - GitHub
  - oss
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

这是 [is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/) 第 8 天的文章。

## 前言

公开 OSS 后，用户不仅能够看到源代码，也能够了解变更评审、依赖关系管理、漏洞报告流程等开发与运营流程。  
本文以 OSS 为主题，结合评分解读和实践示例，介绍如何利用 OpenSSF Scorecard 改进安全运营。  

本文使用 Scorecard v5.6.0。

**本次的测量对象与结果**
* [用于测量的工具（matrix-renderer）](https://github.com/ubata-mamezou/matrix-renderer)（从 YAML 生成矩阵图片的 OSS）
* [npm](https://www.npmjs.com/package/matrix-renderer)
* [评分测量结果](https://scorecard.dev/viewer/?uri=github.com/ubata-mamezou/matrix-renderer)
* [评分测量结果的变化](https://ubata-mamezou.github.io/matrix-renderer/scorecard/)

## 什么是 OpenSSF Scorecard

OpenSSF 是一个致力于提升 OSS 安全性的组织。  
Scorecard 是其项目之一，会从多个维度检查仓库设置以及开发/运营流程，并评估安全方面的实践情况。  

Scorecard 会检查分支保护、评审、依赖关系固定、安全策略等项目的开发/运营流程。  
它并非漏洞扫描或测试的替代品，而是应根据需要配合使用的工具。

各项检查均基于自动检测的启发式规则，可能存在误报和漏报。请不要仅凭评分判断安全性，而应确认判定理由和实际运营情况。检查内容和评分计算方式也会因版本而变化。  

## 与类似工具的区别

| 机制 | 主要检查内容 | 与 Scorecard 的区别 |
|---|---|---|
| OpenSSF Scorecard | 仓库设置、开发/运营流程 | 从多个项目评估项目在安全方面的实践 |
| CodeQL 等代码分析 | 源代码中可能导致漏洞的模式 | 分析代码本身，不评估评审或分支保护的运营情况 |
| 依赖关系扫描 | 依赖包的漏洞和更新状况 | 用于调查包级别的风险，不同于对整个仓库运营情况的评估 |

这些工具并非竞争关系，而是检查对象不同的互补关系。  
即使 Scorecard 评分很高，也不能证明源代码或依赖关系中不存在漏洞。  

## 从应用到改进的流程

1. 确定目标仓库  
2. 使用 Scorecard 进行评分测量  
   通过 GitHub Actions 测量并上传评分。

   :::info  
   虽然也可以使用 Scorecard CLI 进行测量，但[官方 README 的运行环境说明](https://github.com/ossf/scorecard/blob/v5.6.0/README.md#prerequisites)指出，在 Windows 上可能会出现问题。  
   在 Windows 环境中，请考虑使用 GitHub Actions。  
   :::
3. 确认评分  
   已公开的评分可通过 `https://scorecard.dev/viewer/?uri=github.com/{所有者名称}/{仓库名称}` 查看。  
   从权重较高且评分较低的部分开始确认原因。  

   :::info  
   每项检查的分数为 0～10 分。  
   总分并非简单平均，而是按风险等级加权的平均值（Critical：10、High：7.5、Medium：5、Low：2.5）。  
   即使总分相同，明细也可能不同，因此除了总分外，还应确认各项具体指出的问题。  
   :::
4. 研究应对方法  
   确定应对方针并进行处理。  
   对于无法应对的项目，不要勉强处理，而应予以接受。  
   处理后重新测量，逐步改进安全运营。  

## 测量结果的输出格式

SARIF（Static Analysis Results Interchange Format）是用于交换静态分析工具结果的、基于 JSON 的[标准格式](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html)。  
在将 Scorecard 的检测结果导入 GitHub Code Scanning 时使用。

在 [Scorecard GitHub Action v2.5.0](https://github.com/ossf/scorecard-action/blob/v2.5.0/README.md#inputs) 中，可为 `results_format` 指定以下 3 种格式。

* `sarif`：用于导入 GitHub Code Scanning 等的格式。
* `json`：将测量结果保存为 JSON 的格式。
* `intoto`：使用 in-toto 证明声明封装 JSON 测量结果的格式。

:::info
可通过 [Scorecard CLI v5.6.0](https://github.com/ossf/scorecard/blob/v5.6.0/README.md#formatting-results) 的 `--format` 指定的格式为文本（`default`）和 `json`。  
请注意 CLI 与 Action 支持的格式不同。
:::

## 使用场景

* 希望检查 OSS 的报告流程、变更管理等基础安全运营时。
* 希望向用户展示仓库的运营状况，并确定改进优先级时。
* 希望将定期测量集成到 CI 中，并跟踪设置变更后的状态时。

## 评估项目、评估对象及应对方法

以下是 Scorecard v5.6.0 的评估项目。  
风险等级为该版本定义的分类。  

评估项目的说明、检测范围和评分标准可能会发生变化。  
此外，部分项目依赖 GitHub 上的信息或特定工具、文件进行检测，因此即使实际上已采取对策，也可能得到较低分数。

| 评估项目（风险） | 评估对象 | 提升评分的应对方法 |
|---|---|---|
| Binary-Artifacts（High） | 源代码仓库中是否包含可执行格式的构建产物 | 将构建产物与源代码分开，不要在仓库中包含不必要的生成二进制文件，并确保可以从源代码重新构建 |
| Branch-Protection（High） | 默认分支和发布分支的保护 | 限制 force push 和删除操作，并在可能范围内设置 PR、评审和必需的 CI 检查。还应确认管理员权限和 Bypass。 |
| CI-Tests（Low） | 是否在合并 PR 前执行测试且测试成功 | 将测试集成到 CI 中，并在 PR 中执行。 |
| CII-Best-Practices（Low） | OpenSSF Best Practices Badge 的获取情况 | 如果获取徽章对项目有益，请确认要求后申请。 |
| Code-Review（High） | 最近的变更是否经过人工评审 | 由人工在 PR 中进行评审和批准。包括 AI 在内的 bot 评审不计入。单人开发很难持续获得高评价。 |
| Contributors（Low） | 最近的变更中是否有来自多个组织的贡献者 | 根据 GitHub Profile 的 Company 信息等进行判定。要获得最高评价，最近 30 个提交中需要至少有来自 3 家公司的贡献者，且每位贡献者各有 5 个以上提交。应促进实际的协作开发或社区参与。 |
| Dangerous-Workflow（Critical） | GitHub Actions 中是否存在不受信任代码的危险 checkout 或脚本注入 | 不要通过 `pull_request_target` 等方式将不受信任代码带入具有权限的执行环境。不要将事件输入直接嵌入 Shell 字符串，并最小化权限和机密信息的暴露。 |
| Dependency-Update-Tool（High） | 是否能够检测到 Dependabot 或 Renovate 的配置 | 配置更新工具，并持续确认和处理创建的更新 PR。由于 Scorecard 的判定主要基于工具是否已配置，因此 PR 是否被正确运营需要另行确认。 |
| Fuzzing（Medium） | 是否存在 OSS-Fuzz、ClusterFuzzLite 或受支持的模糊测试/基于属性的测试 | 应从输入解析器等高风险位置开始考虑。v5.6.0 仅检测 JavaScript/TypeScript 的 `fast-check` 等受支持机制。 |
| License（Low） | 是否已声明表明使用条件的许可证 | 选择适合项目的许可证，并在仓库根目录放置可被识别格式的 LICENSE 文件。 |
| Maintained（High） | 仓库是否有持续的维护活动 | 持续处理 Issue、更新依赖关系和进行必要修复。创建后不足 90 天时无法评估维护状态。 |
| Packaging（Medium） | 是否通过 CI/CD 发布包 | 自动化发布到 npm 等注册表。 |
| Pinned-Dependencies（Medium） | 用于构建和发布的依赖关系是否已固定 | GitHub Actions 应固定为完整提交 SHA，容器应固定为 digest，应用依赖应管理 lockfile。还应配合使用更新工具，避免长期搁置旧的固定版本。 |
| SAST（Medium） | 是否使用 CodeQL 等静态分析 | 将 CodeQL 等集成到 CI 中，并在 PR 或定期执行中确认结果。 |
| Security-Policy（Medium） | 是否有说明漏洞报告方法和披露方针的策略 | 在根目录放置 `SECURITY.md`，说明安全报告渠道、适用版本、应对方针及时间参考。还应确认所记载的报告渠道实际上可用。 |
| Signed-Releases（High） | 已发布的 Release 是否有签名或来源信息 | 将 Scorecard 可识别的签名文件或 provenance 附加到 Release。v5.6.0 中，检测到签名文件得 8 分，检测到 `*.intoto.jsonl` 格式的 provenance 得 10 分。此检查不会验证签名本身的有效性。 |
| Token-Permissions（High） | GitHub Actions 的令牌权限是否已最小化 | 在 Workflow 顶层限制权限，仅按 Job 授予必要的写入权限。避免使用 `write-all`，并为每个 Workflow 适当设置权限。 |
| Vulnerabilities（High） | 使用 OSV 检查项目及依赖关系中的漏洞 | 修复相关代码或依赖；若无法修复，则评估影响和替代措施。即使作为例外处理，也应明确说明理由，不要轻易忽略。 |
| SBOM（Medium） | 是否创建和分发软件物料清单 | 生成 CycloneDX 或 SPDX 格式的 SBOM，并尽可能与发布产物一同公开。由于未包含在 v5.6.0 README 的默认检查列表中，应根据需要单独处理。 |
| Webhooks（Critical，实验性） | 是否为仓库 Webhook 配置了用于验证发送方的令牌 | 使用 Webhook 时，应在接收端验证签名/secret，并安全管理 secret。若没有目标 Webhook 或无法获取结果，请确认是否适用。 |

**Branch-Protection**  
[官方说明](https://github.com/ossf/scorecard/blob/v5.6.0/docs/checks.md#branch-protection)
* 分支保护规则的设置
  * 删除不必要的 Bypass 设置，并将保护规则应用于管理员
  * ✅ Block deletions
  * ✅ Block force pushes
  * ✅ Require a pull request before merging
    * Required approvals: 2
    * ✅ Dismiss stale pull request approvals when new commits are pushed
    * ✅ Require review from Code Owners
    * ✅ Require approval of the most recent reviewable push
  * ✅ Require status checks to pass
    * ✅Require branches to be up to date before merging
    * Required Status checks: 至少设置一个 CI Job 名称（例如：build 或 **test**）
* Code Owner 的设置
  * 若要强制进行 Code Owner 评审，需要定义 `.github/CODEOWNERS`。
    ```
    * @github-username
    ```

**CI-Tests**  

检查最近约 30 个提交的 GitHub Checks/Statuses，并根据 `name` 属性中包含的文本判断是否有成功的执行。  
由于有时无法检测到工具或 Job 名称，因此低分并不一定意味着没有执行测试。  

本次尽管在 CI 中执行了测试，但评分在每次测量时都会下降。  
由于执行测试的 Job 名称中不包含 `test`，将 `name` 属性改为 `Build, Test and Verify` 后，开始获得评分。  
这是因为在 `name` 中包含 `test` 后，Scorecard 能够将 CI 的执行检测为测试。

:::info  
**需要包含在 name 属性中的文本**  

`appveyor`、`buildkite`、`circleci`、`e2e`、`github-actions`、`jenkins`、`mergeable`、`test`、`travis-ci`、`woodpecker`  
:::

**Fuzzing**  
[模糊测试示例](https://github.com/ubata-mamezou/matrix-renderer/blob/main/test/fuzz.test.js)

**Maintained**  
GitHub 仓库创建后 90 天内不会评估维护状态。  
由于本次测量时符合此条件，因此始终为 0 分。  

**Pinned-Dependencies**  
通过指定 Action 的 SHA 固定依赖关系。

**Signed-Releases**  
将目标 npm 归档文件作为 subject 生成 SLSA provenance，并保存为 Sigstore bundle。在验证 bundle 后，将其与 npm 归档文件一同作为 GitHub Release 的资产附加。  
完整代码请参阅[此处](https://github.com/ubata-mamezou/matrix-renderer/blob/main/.github/workflows/publish.yaml)。

```yaml
  # 仅列出相关步骤

      # 为目标 npm 归档文件生成 SLSA provenance，并注册到 GitHub Attestations
      # 通过 OIDC identity，可以验证是哪个 workflow 执行创建了此产物
      - name: Attest npm package provenance
        id: attest
        uses: actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4
        with:
          # 将通过 npm pack 创建的 tarball 本身作为 provenance 的 subject
          subject-path: ${{ steps.package.outputs.path }}

      # 验证已签名的 provenance bundle 后，以用于附加到 Release 的名称进行复制
      - name: Verify attestation and prepare release assets
        id: release-assets
        env:
          PACKAGE_PATH: ${{ steps.package.outputs.path }}
          BUNDLE_SOURCE: ${{ steps.attest.outputs.bundle-path }}
        run: |
          set -euo pipefail
          BUNDLE_PATH="${PACKAGE_PATH}.sigstore.json"
          # 验证 bundle 中的 subject 与此 tarball 一致，且由指定仓库的 publish.yaml 签名
          gh attestation verify "$PACKAGE_PATH" \
            --bundle "$BUNDLE_SOURCE" \
            --repo "$GITHUB_REPOSITORY" \
            --signer-workflow "github.com/$GITHUB_REPOSITORY/.github/workflows/publish.yaml"
          # 将已验证的 bundle 附加到 Release，并输出供下一步骤使用的路径
          cp "$BUNDLE_SOURCE" "$BUNDLE_PATH"
          echo "bundle_path=$BUNDLE_PATH" >> "$GITHUB_OUTPUT"

      # --generate-notes 使用 .github/release.yml 的分类设置，列出自上次 release 以来的 PR
      # 对于已有 Release，不重新创建说明，仅替换包和 bundle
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

此 Workflow 附加的 `.sigstore.json` 是包含 SLSA provenance 的已签名 Sigstore bundle。  
Scorecard v5.6.0 会将其检测为签名文件，但不会将其识别为 provenance，因此实际测量结果为 8 分。  
在该版本中，被检测为 provenance 并获得满分 10 分的是 `*.intoto.jsonl` 格式。  
此外，此检查不会验证附加文件的签名。  

:::

**Token-Permissions**  

权限最小化：可以通过 `permissions: {}` 禁用默认权限，再向 Job 授予所需权限来应对。

## 通过 GitHub Actions 测量评分

以下是使用 Scorecard v5.6.0，从 GitHub Actions 公开 SARIF 格式结果的 Workflow 示例。  
Scorecard Action v2.5.0 的官方 README 支持的触发器为 `push` 和 `schedule`。  
实际的测量处理请参阅[此处](https://github.com/ubata-mamezou/matrix-renderer/blob/main/.github/workflows/_scorecard.yaml)。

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

      # 评分测量
      - name: Run analysis
        uses: ossf/scorecard-action@fa7117db83c52d787ae5a89f350999701505d78e # v2.5.0
        with:
          results_file: results.sarif
          results_format: sarif
          # 公开测量结果
          publish_results: true

      # 上传测量结果
      - name: Save results for inspection
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          name: scorecard-results
          path: results.sarif
          # 保存期限（天）
          retention-days: 5

      # （附录）将测量结果注册到 Code Scanning
      - name: Upload to code-scanning
        uses: github/codeql-action/upload-sarif@9b3254085494b55a0f7c4c2b3d2d52cc712ce370 # v4.39.1
        with:
          sarif_file: results.sarif
```

:::info  
* 注册公开结果需要 `id-token: write`。  
* 注册到 Code Scanning 需要 `security-events: write`。
:::

## 测量结果

这是截至 2026-12-01 确认公开报告时的结果（Scorecard v5.6.0）。  
由于可比较改进前后的周期较短，因此不会断定评分变化仅仅是设置变更带来的效果，而是结合判定理由进行查看。

| 项目 | 2026-11-27～2026-12-01 的变化 | 截至 2026-12-01 | 判定理由与补充说明 |
|---|---:|---:|---|
| 总分 | — | 7.7 | 加权平均 |
| Branch-Protection | 4 → 9 | 9 | 强化了保护设置。由于将设置应用于管理员的项目处于禁用状态，尚未达到 10 分 |
| CI-Tests | 4 → 5 | 5 | 在最近 8 个已合并 PR 中的 4 个检测到了 CI 测试 |
| Code-Review | — | 0 | 在最近 30 项变更中未能检测到已批准的变更 |
| Contributors | — | 0 | 未能检测到作出贡献的企业或组织 |
| Maintained | — | 0 | 因仓库创建未满 90 天，不属于评估对象 |
| Signed-Releases | — | 8 | 将 `.sigstore.json` 检测为签名文件。未检测到 provenance |

虽然 Code-Review 得 0 分，但并未为了评分而进行形式化应对，而是接受了当前无法获得实质性评审的现状。

**OpenSSF Scorecard 报告**

![OpenSSF Scorecard Report](/img/blogs/2026/1208_leveraging-openssf-to-enhance-sec-ops/openssf-scorecard-report.png)

**OpenSSF Scorecard 变化报告**  

这是我为了查看结果变化而自行制作的每日测量报告示意图。

![OpenSSF Scorecard Report(custom)](/img/blogs/2026/1208_leveraging-openssf-to-enhance-sec-ops/openssf-scorecard-report_custom.png)

## 总结

OpenSSF Scorecard 不应将评分本身作为目标，而可以作为检查安全运营、判断哪些项目需要应对以及哪些项目可以接受的指南。  
在个人开发中，也存在难以改进的项目，以及需要等待一定天数过去的项目。  
请确认判定理由，做出符合项目实际情况的判断，并将定期重新测量用于审视运营情况。

## 参考资料

* [OpenSSF Scorecard](https://github.com/ossf/scorecard)
  * [检查项目与应对方法](https://github.com/ossf/scorecard/blob/v5.6.0/docs/checks.md)
  * [FAQ](https://github.com/ossf/scorecard/blob/v5.6.0/docs/faq.md)
  * [面向初学者的检查指南](https://github.com/ossf/scorecard/blob/v5.6.0/docs/beginner-checks.md)
* [OpenSSF Scorecard GitHub Action v2.5.0](https://github.com/ossf/scorecard-action/blob/v2.5.0/README.md)
* [GitHub Artifact Attestations：展示构建的 provenance](https://docs.github.com/en/actions/security-for-github-actions/using-artifact-attestations/using-artifact-attestations-to-establish-provenance-for-builds)
* [actions/attest v4](https://github.com/actions/attest/tree/v4)
* [OpenSSF Best Practices](https://www.bestpractices.dev/)
