---
title: 面向 Cursor 等 IDE 将 VS Code 扩展也发布到 Open VSX Registry 的 GitHub Actions 工作流及踩坑要点
author: masahiro-kondo
date: 2026-11-30T00:00:00.000Z
tags:
  - vscode
  - GitHub Actions
  - CI/CD
image: true
translate: true

---

## 前言

前几天升级自己开发的 VS Code 扩展 changelog-support 时，有人提交了一个 issue，要求也发布到 Open VSX Registry。

@[og](/blogs/2026/10/23/update-my-vscode-extension-after-3years/)

@[og](https://github.com/kondoumh/changelog-support/issues/34)

我心想，明明已经有 Visual Studio Marketplace，为什么还需要另一个注册表呢，于是问了 Gemini，得到如下回答：

> 在由 Microsoft 运营的官方 Visual Studio Marketplace 的使用条款（Terms of Use）中，明确规定：“可从 Marketplace 下载的扩展只能在 Microsoft 官方产品（Visual Studio Code、Visual Studio、GitHub Codespaces 等）中使用。”
> 因此，第三方 Fork（Cursor、Windsurf、VSCodium、Eclipse Theia 等）通过自行构建的二进制文件调用官方 Marketplace API，直接下载和分发扩展的行为，违反了相关条款。

原来如此。也就是说：

- 官方 VS Code 用户 → 从 Visual Studio Marketplace 安装
- Cursor / Windsurf / VSCodium 等 VS Code Fork 用户 → 由于许可证和技术限制，无法连接官方服务，因此从 Open VSX Registry 安装

大概是这样的一种分工。笔者以前也用过 Eclipse Che、Gitpod 之类的工具，但对 Open VSX Registry 没什么印象。

| 类别 | 代表性编辑器与环境 | 使用的注册表 |
|:----|:----|:----|
| Microsoft 官方产品 | VS Code / GitHub Codespaces | Visual Studio Marketplace |
| 搭载 AI 的 Fork 类 IDE | Cursor / Windsurf / Trae | Open VSX Registry（＋独立缓存） |
| OSS、注重隐私类 | VSCodium / Eclipse Theia | Open VSX Registry |
| 云端、浏览器 IDE | Google Cloud Workstations / Firebase Studio / Gitpod / code-server | Open VSX Registry |

因此，我决定在发布 changelog-support 时，通过 GitHub Actions 构建一个同时发布到 Visual Studio Marketplace 和 Open VSX Registry 的工作流。

## 工作流的构成

发布到 Visual Studio Marketplace 时提供了 @vscode/vsce 命令，发布到 Open VSX Registry 时则提供了 ovsx 命令。

如下所示，我将任务拆分为了 3 个。

- 扩展包构建
- 发布到 Visual Studio Marketplace
- 发布到 Open VSX Registry

```mermaid
flowchart LR
    job1["包构建"]
    
    subgraph 并行执行
        direction TB
        job2["发布到 Visual Studio Marketplace"]
        job3["发布到 Open VSX Registry"]
    end

    job1 --> job2
    job1 --> job3

```

没有将其做成单个任务中的串行步骤，原因后文会说明。

以下是创建的完整工作流。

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

### 工作流的流程

- 构建任务
  - 触发条件：推送 `v*` 标签（以及手动 workflow_dispatch）
  - 安装依赖
  - 确认标签版本与 package.json 中的版本一致
  - 构建包
  - 将构建完成的包作为 Artifact 上传
- 发布到 Visual Studio Marketplace
  - 下载 Artifact
  - 使用存储在 Secret 的 VSCE_PAT 中的 PAT，通过 vsce 命令发布
- 发布到 Open VSX Registry
  - 下载 Artifact
  - 使用存储在 Secret 的 OVSX_PAT 中的 PAT，通过 ovsx 命令发布

### 工作流实现要点

#### 通过任务分离提升重跑容错能力（确保幂等性）

如果在单个任务中串行执行 vsce publish 和 ovsx publish，当其中一方成功、另一方因超时或令牌过期而失败时，重新运行后，已经成功的一方会报出“相同版本已存在”的错误，最终不得不重新打标签。由于在 build 中将 VSIX 制作为 Artifact，并将 publish-marketplace 和 publish-open-vsx 分为独立的并行任务，因此可以仅针对失败一方的任务执行“Re-run failed jobs”。

#### 标签与 package.json 的版本一致性检查

在 `Verify tag and package version match` 步骤中，加入了一个保护机制：如果 `v*` 标签的版本与 package.json 的 version 不一致，就立即失败。这样可以避免标签名称与版本不一致的事故。

#### 共享单一 Artifact（VSIX）

由于向两个注册表分发的是同一个已构建的 .vsix 文件，因此不会出现“Marketplace 版本和 Open VSX 版本的构建环境或包内容略有不同”的情况。

## 向 OpenVSX Registry 注册 publisher 的流程

虽然先创建了工作流，但容易踩坑的其实是 Open VSX Registry 的账户创建和 publisher 认证。如果已经通过认证当然没问题，不过笔者是第一次操作，所以遇到了一些阻碍。大致流程如下。

- 使用 GitHub 登录 Open VSX
- 从 Open VSX 的 Profile 中选择 Log in with Eclipse
  - （没有账户时）在 Eclipse Foundation 创建账户
- 同意显示的 Publisher Agreement
- 在 Open VSX Registry 创建 publisher 的 namespace
- 新签发用于发布的 PAT
- 通过 Open VSX Registry 的 issue 申请 namespace 所有者 claim
  - 作为证明材料，提交 GitHub 仓库或 Visual Studio Marketplace 页面
- 申请获得批准后，将扩展发布到 namespace

:::info
即使 namespace 尚未获批，也可以通过 ovsx 命令执行发布操作。这种情况下，用户能在 Registry 中看到扩展，需要等到 namespace 获批之后。
:::

## 笔者踩到的坑

**尝试签发 PAT 时，尽管已经通过 GitHub 登录，仍提示 GitHub 用户未注册到 Eclipse Foundation**

需要在 Eclipse Foundation 的 Profile 中注册 GitHub User。显示如下图时就没问题了 🙆。

![Eclipse Foundation profile page](/img/blogs/2026/1130_publish-vscode-extensions-to-openvsx-registry/eclipse-foundation-profile.png)

**没有创建 namespace 就尝试发布 VSIX，因此出现了不存在 namespace 的错误**

要注册扩展，publisher 的 namespace 是必需的。扩展的发布 URL 如下所示。

`https://open-vsx.org/extension/<publisher-namespace>/<extension-name>`

**任务成功了，但扩展页面没有创建，搜索也找不到**

这是因为 namespace 尚未验证。

![Eclipse Foundation profile page](/img/blogs/2026/1130_publish-vscode-extensions-to-openvsx-registry/namespace-not-verified1.png)

如下所示，扩展实体虽然已经存在，但处于尚未公开的状态。

![Eclipse Foundation profile page](/img/blogs/2026/1130_publish-vscode-extensions-to-openvsx-registry/namespace-not-verified12.png)

namespace 的验证是公开所必需的。它并不是像 GitHub Actions 的 Marketplace 那样，即使不是 verified publisher 也可以发布。

笔者提交申请的 issue 如下。

- [Claiming namespace `kondoumh` · Issue #16435 · EclipseFdn/open-vsx.org](https://github.com/EclipseFdn/open-vsx.org/issues/16435)

作为证明材料，提交了以下内容。

```markdown
- GitHub repository: https://github.com/kondoumh/changelog-support
- package.json publisher: kondoumh
- repository metadata: https://github.com/kondoumh/changelog-support/blob/master/package.json
- Marketplace extension: https://marketplace.visualstudio.com/items?itemName=kondoumh.changelog-support
- GitHub account: https://github.com/kondoumh
```

提交申请后，第二天早上就获得了批准，也顺利生成了公开页面。

[kondoumh.changelog-support | Open VSX Registry](https://open-vsx.org/extension/kondoumh/changelog-support)

皆大欢喜。

:::column: UX 还可以再改进一些
我本不愿意吐槽 Open VSX Registry 这个崇高的项目，不过如果能再稍微改善一下注册流程的 UX，降低注册门槛，开发者和用户应该都会更开心。。
:::

## 结语

以上就是将自制 VS Code 扩展通过 GitHub Actions 工作流同时发布到 Visual Studio Marketplace 和 Open VSX Registry 的过程。为一个几乎没人下载的扩展进行多注册表发布，并实现周到的 CI/CD 支持，感觉多少有些微妙；不过版本升级会变得更轻松，而且也可以认为，这为从 kondoumh 这个 publisher 发布第二、第三个扩展打下了基础。
