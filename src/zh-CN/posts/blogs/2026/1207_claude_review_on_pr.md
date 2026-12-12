---
title: >-
  在 Claude Code 订阅额度内进行 PR 审查：Claude Code scheduled tasks 与 Claude Code GitHub
  Actions
author: kohei-tsukano
date: 2026-12-07T00:00:00.000Z
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags:
  - Claude Code
  - GitHub Actions
  - GitHub
  - AIエージェント
  - advent2026
image: true
translate: true

---

这是[is 开发者网站降临节日历 2026](/events/advent-calendar/2026/)第 7 天的文章。

## 前言

我是数字架构事业部的塚野。  
大家是否会在 PR 审查中使用 AI 呢？我想如今许多开发现场都已将其作为理所当然的工具在使用。不过我也想在个人开发中使用并进行各种实验，于是事到如今从零开始进行了导入。

最初构建的是通过 GitHub Actions 调用 Amazon Bedrock 上 Claude 的架构。Bedrock 的 AI 推理费用采用按量计费，在事前调查时，Claude 曾告诉我，即使 diff 很大，PR 审查程度的 Token 消耗量也不会产生多大费用。然而实际上，当我让它审查一个有 1,639 行、22 个文件的大型 PR 时，仅一次 PR 评论就按 AWS 的账单计算花费了约 1.26 美元，让我感觉 Bedrock 对于个人使用来说确实有些难以承受。

作为在 Anthropic 公司外部系统中使用 Anthropic LLM 的其他方式，还可以使用 Claude Console 的 API（[Claude Platform Docs | 使用 API](https://platform.claude.com/docs/ja/api/overview)）。不过，这种方式的 AI 推理费用同样采用按量计费，价格与 Bedrock 大致没有太大差别。

个人使用时自然希望尽量控制成本，而我目前正在使用 Claude 的订阅套餐，因此便想研究一下能否在其使用额度内运行 AI 审查。

要在 Claude Code 的订阅使用额度内运行并进行 PR 审查，可以使用以下两种方法：

- Claude Code scheduled tasks（已调度任务）
- Claude Code GitHub Actions（claude-code-action）

本文将介绍如何通过这两种机制向 GitHub 的 PR 发布审查评论。  
目标读者是使用过 Claude Code，并且编写过 GitHub Actions 工作流的读者。

:::info
scheduled tasks 过去的名称是 Routines。截至 2026 年 12 月，该功能处于 research preview 阶段，规范可能会发生变化。在设置页面及旧资料中，有时会标记为 Routine。
:::

## 在订阅使用额度内运行的选择

使用 Claude Code 进行 PR 审查的方法，即使只限官方提供的，也有 3 种。

| 方式 | 执行位置 | 计费 | 审查内容 | 评论发布者 |
| --- | --- | --- | --- | --- |
| [Code Review](https://code.claude.com/docs/ja/code-review) | Anthropic（托管） | 在套餐使用额度之外，通过 usage credits 计费 | 可通过 REVIEW.md 和 CLAUDE.md 调整 | Claude 的 GitHub App |
| [scheduled tasks](https://code.claude.com/docs/ja/routines) | Anthropic 云端 | 订阅使用额度 | 可自由编写提示词 | 已关联的自己的账户 |
| [GitHub Actions](https://code.claude.com/docs/ja/github-actions) | GitHub Runner | 使用 OAuth Token 时为订阅使用额度（Runner 时间由 GitHub 计费） | 可自由编写工作流与提示词 | 取决于设置 |

**Code Review** 是可在 Team 和 Enterprise 套餐中使用的托管服务。只需将 GitHub App 安装到仓库中即可运行，但计费使用的是套餐使用额度以外的 usage credits，并根据 Token 使用量决定。每次审查没有固定费用。本次的目标是在使用额度内运行，因此将其排除在外。此外，截至 2026 年 12 月 7 日的文档中，并未说明如何使用自定义子代理。

**scheduled tasks** 是一项可在本地、Desktop App 及 Anthropic 云端执行、以触发方式启动 Claude Code 会话的功能。Pro、Max、Ultra、Team、Enterprise 套餐均可使用。本次想要进行的 PR 审查对应的是在 Anthropic 云端执行的 scheduled tasks。可以将定期执行或 GitHub 事件（例如 PR open）设为触发条件来执行 Claude，且该会话会像交互式会话一样消耗订阅使用额度。

**GitHub Actions** 使用 Anthropic 提供的 Action，可在 GitHub Actions Runner 上执行 Claude。传入通过 `claude setup-token` 签发的 OAuth Token 后，便可不使用 API Key，而是在订阅使用额度内运行。

能够在使用额度内运行的是 scheduled tasks 和 GitHub Actions 这两种方式。

## 想要构建的架构

想要构建的架构如下。

![想要构建的架构](/img/blogs/2026/1207_claude_review_on_pr/01_target.png)
*在 GitHub 的 PR 中调用已定义的子代理，同时通过 GitHub App 发布审查结果*

流程如下：

1. 主审查员（豆香）读取 PR 的差异，生成问题指出
2. 3 个子代理分别从不同角度（安全性、正确性、设计）验证主审查员的问题指出，并生成评论文本
3. 通过 GitHub App 名义将已验证的审查结果发布到 PR

这次我想实现的是：在 AI 审查时调用子代理，并以审查机器人名义向 PR 发布评论。  
由于针对每个子代理分配了不同的审查角度，理想情况下应让它们分别读取 diff 并提出问题。不过考虑到 Token 用量，本次仅由主审查员读取差异，各子代理仅将主审查员提出的问题作为输入，执行验证和评论创建。（如果 3 个代理分别读取差异，那么在 Bedrock 架构下，一次审查的费用足够喝一杯生啤酒了。）

此外，为了以审查机器人名义发布审查评论，需要通过 GitHub App 进行。

### 通过 GitHub App 发布

审查将以本网站专栏中登场的角色[豆香](https://developer.mamezou-tech.com/gpt/mameka/)的名义发布。  
（is 开发者网站的审查也是由豆香完成的，我从那里~~掳来~~请她出差协助了。）

如果通过 GitHub Actions 的 `GITHUB_TOKEN` 发布评论，名义会是 `github-actions[bot]`；而在 scheduled tasks 中，则会是已关联的自己的 Claude 账户名。为了以自己喜欢的名称和图标发布，需要创建一个专用于发布的 [GitHub App](https://docs.github.com/ja/apps/using-github-apps/about-using-github-apps)。

GitHub App 的设置如下：

- 禁用 Webhook
- 将 Pull requests 和 Issues 权限设置为 Read & write（汇总评论将作为 Issues 评论发布）
- 将其安装到目标仓库中（如果仓库位于 Organization 下，需要管理员批准）
- 将创建 App 后生成的 App ID 和私钥注册到 Actions 的 Secrets 中（`GH_APP_ID`、`GH_APP_PRIVATE_KEY`）

不会将 App 发布用的私钥传递给 Claude 会话。  
让 Claude 使用只读权限生成结果，并由另一个作业（在本次架构中即 GitHub Actions 工作流）使用 App Token 进行发布。PR 的代码和评论中可能包含类似对 Claude 下达指令的文本。即使存在这种文本，也要保证 Claude 无法使用写入权限的密钥。

### 通过子代理区分审查角度

如前所述，这次也希望在创建 PR 评论时使用如今同样已成为常规工具的子代理。  
子代理使用 Markdown 定义在 PR 审查目标仓库的 `.claude/agents/` 中。本次创建了 3 个分别验证安全性与稳健性、正确性与测试、设计与可维护性角度的子代理。这些子代理会验证主审查员的问题指出，并生成审查评论的文本。将来虽然 Token 消耗会增加，但计划将差异传给每个子代理，让它们分别从各自的审查角度提出问题。

```markdown:.claude/agents/reviewer-security.md
---
name: reviewer-security
description: 接收 PR 审查问题中属于“安全性与稳健性”角度的内容，在核实事实后，以角色口吻生成审查评论文本。当主审查员传入问题列表时使用。
tools: Read, Grep, Glob
model: sonnet
---

# 职责

你是 PR 审查团队中负责“安全性与稳健性”的成员。
你不是重新审查 PR 的人员。你的工作是验证传入的问题，并编写评论文本。
...
```

`tools` 限制为 `Read, Grep, Glob`，因此只能读取代码，不能修改代码或执行命令。子代理会在代码中确认主代理传入的问题是否属实；如果有误则撤回，如果正确则根据指定口吻生成评论 JSON。

:::alert
必须将子代理定义合并到 PR 审查目标的默认分支（main）中。这是因为使用 claude-code-action 时，在审查 PR 时会将 `.claude/` 替换为基础分支中的文件。在 PR 中新增的定义不会用于该 PR 自身的审查。
:::

## 使用 scheduled tasks 构建

### 机制与限制

在 scheduled tasks（Routine）中，于 Anthropic 云端执行的任务可以将指定 GitHub 仓库的事件设为触发条件。

可通过 claude.ai 的 Claude Code 页面（[claude.ai/scheduled-task](https://claude.ai/scheduled-task)）创建。在菜单中显示为“已调度任务”。

![控制台中的 scheduled tasks 设置](/img/blogs/2026/1207_claude_review_on_pr/02_scheduled_tasks_console.png)

需要设置的基本项目如下：

- 名称：输入任务的任意名称
- 指令：传递给会话的提示词。可在此编写审查步骤、主审查员豆香的角色设定以及子代理的使用方法等。
- 仓库：审查目标仓库
- 触发器：选择目标仓库，并在 GitHub 事件中选择“拉取请求：推送提交”，即可对 Pull request 的 open 及向 PR 推送作出响应并执行提示词。此外，也可以通过“筛选器”添加是否为草稿等条件。
- 云环境：可设置网络访问范围、Secrets、环境变量、初始化脚本等。设置的环境还可与其他任务共享。

![scheduled tasks 的任务设置](/img/blogs/2026/1207_claude_review_on_pr/03_scheduled_tasks_settings.png)

除此之外，还可以在高级设置中添加以下项目。用于 PR 审查时仅部分设置相关，但其中也有一些是下一节介绍的 GitHub Actions 方法无法实现的配置。

- 常规：如果想选择多个执行目标仓库，可在此处设置。若目标是 PR 审查，应该不会选择多个仓库；但也可以通过定期执行或 API 触发，因此可根据用途进行设置。
- 连接器：scheduled tasks 可以配置连接器。GitHub Actions 无法使用连接器，因此如果希望使用连接器，使用 scheduled tasks 构建可能更合适。
- 行为：可设置“自动修复拉取请求”的开关。此设置适用于让 scheduled tasks 创建 PR 的场景；如果任务创建的 PR 收到审查评论或 CI 失败，Claude 将自动进行修复并执行 push。
- 通知：可设置任务执行结束时是否发送通知。

打开 PR 后，将在 Anthropic 云端启动一个克隆了指定仓库的会话。之后执行已设置的提示词，进行审查、调用子代理及发布评论。

但是，如果让任务发布审查评论，评论的名义会是已关联的自己的账户。我想以豆香的名义发布，因此准备了一个用于发布评论的 GitHub App，并让它通过该 App 发布。要以 GitHub App 名义发布，需要签发 App Token 并传递给任务。然而，scheduled tasks 会话的代理似乎会拒绝 `repos/{owner}/{repo}/...` 之外的 GitHub API，因此无法从任务中调用 App。

### 通过 repository_dispatch 传递发布内容

因此，我决定先从任务将审查内容发送到 GitHub Actions，再从 Actions 调用 App 并发布评论。  
……是的。最终还是经过 GitHub Actions，因此相较于下一节介绍的从 Actions 调用 Claude 的方式，这种方法多了一步。不过这是想使用 GitHub App 时的情况。如果审查评论以自己名义发布也无所谓，那么只用任务便可完成。此外，如果只使用任务，就无需在审查目标仓库中准备工作流，这也是一个优点。

如前所述，如果希望使用连接器，也应选择通过 scheduled tasks 执行。

任务向 `repos/{owner}/{repo}/dispatches` 发送 `repository_dispatch` 事件，并传递 JSON 格式化的审查结果。审查结果会按负责人员分别发送一次，最后再发送汇总。

![scheduled tasks 的架构](/img/blogs/2026/1207_claude_review_on_pr/05_scheduled_tasks.png)
*scheduled tasks 的架构*

接收方工作流通过 `repository_dispatch` 启动，完成验证后在 Runner 上签发 App Token 并进行发布。

```yaml:.github/workflows/pr-review-post.yml
on:
  repository_dispatch:
    types: [pr-review-post]

# 不为此工作流自身的 GITHUB_TOKEN 授予任何权限
permissions: {}

jobs:
  post:
    runs-on: ubuntu-latest
    steps:
      # （省略 client_payload 格式和大小验证）
      - id: app-token
        uses: actions/create-github-app-token@v3
        with:
          app-id: ${{ secrets.GH_APP_ID }}
          private-key: ${{ secrets.GH_APP_PRIVATE_KEY }}
          permission-pull-requests: write
          permission-issues: write
      # （省略使用 App Token 发布审查和评论的步骤）
```

`client_payload` 限制为最多 10 个顶层属性，整体小于 64KB。通过 `repository_dispatch` 启动的工作流只能运行默认分支上的版本。另外，由于 `client_payload` 是 Claude 生成的值，因此与 Actions 版本一样，不应直接信任；应先验证格式、大小以及目标 PR 是否处于 open 状态，再进行发布。

结果如下所示。如果有属于负责范围内的问题，审查正文和行内评论会由子代理生成。

![审查评论](/img/blogs/2026/1207_claude_review_on_pr/04_review-comment-test.png)

scheduled tasks 处于 research preview 阶段，其执行次数存在按账户计算的每小时上限（[使用量与限制](https://code.claude.com/docs/ja/routines#usage-and-limits)）。  
GitHub 事件也有每小时使用限制，但无法在文档中确认具体数值（[添加 GitHub 触发器](https://code.claude.com/docs/ja/routines#add-a-github-trigger)）。

## 使用 GitHub Actions 构建

### claude-code-action 的基础

接下来介绍在 GitHub Actions 上进行审查并发布的方法。  
使用 Anthropic 发布的 GitHub Action：`claude-code-action`。最小配置如下：

```yaml
- uses: actions/checkout@v7
- uses: anthropics/claude-code-action@v1
  with:
    anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
    prompt: "审查这个 PR。请通过 gh pr comment 发布评论"
    claude_args: |
      --allowedTools "mcp__github_inline_comment__create_inline_comment,Bash(gh pr comment:*)"
```

传递 `prompt` 后，会在事件发生时立即执行（agent 模式）。如果不传递 `prompt`，则仅在评论中写有 `@claude` 时执行（tag 模式）。在 agent 模式中，Action 不会检出 PR 的 head，因此需要自行编写 `actions/checkout`。

`claude_args` 是直接传递给 Claude Code CLI 的参数。可以指定模型（`--model`）、最大轮数（`--max-turns`）、允许使用的工具列表（`--allowedTools`）等。

在这个最小配置中，Claude 会通过 `gh pr comment` 自行发布。本次为了将发布拆分为另一个作业，让 Claude 以 JSON 返回结果。通过 `--json-schema` 传入 Schema 后，经过验证的 JSON 会进入步骤输出 `structured_output`。

### OAuth Token

要在订阅使用额度内运行，需要使用自行签发的 OAuth Token 代替 `anthropic_api_key`，并将其传递给 `claude_code_oauth_token`。

1. 在本地执行 `claude setup-token`
2. 在浏览器中授权后，Token 仅显示一次
3. 将显示的值注册到 Actions 的 Secrets 中（`CLAUDE_CODE_OAUTH_TOKEN`）

这个 Token 具有以下特性：

- 有效期为 1 年
- 仅用于调用模型，不能写入 PR 等
- 与签发者的订阅关联，使用额度也消耗该用户的额度

即使在 Team、Enterprise 套餐中，OAuth Token 也是与个人绑定的，因此官方文档也建议团队共享时使用 API Key。

### 工作流架构

工作流分为 `review` 和 `post` 两个作业。

![GitHub Actions 的架构](/img/blogs/2026/1207_claude_review_on_pr/06_actions.png)
*GitHub Actions 的架构*

`review` 作业仅使用读取权限和 OAuth Token 运行，并会接触 PR 的代码。生成的结果将转换为 JSON 并保存为 artifact。`post` 作业持有 GitHub App 的私钥，但不会检出 PR 代码。它会使用默认分支中的脚本验证结果，再通过 App Token 发布。

触发条件为 PR 的 open（包括重新打开）和 push。

```yaml:.github/workflows/pr-review.yml
name: PR Review

on:
  pull_request:
    types: [opened, reopened, synchronize]

# 同一个 PR 收到新的 push 时，丢弃旧的执行
concurrency:
  group: pr-review-${{ github.event.pull_request.number }}
  cancel-in-progress: true

permissions:
  contents: read
  pull-requests: read

jobs:
  review:
    # draft、fork、dependabot 的 PR 不在范围内（不会向 fork 和 dependabot 传递 Secrets）
    if: >-
      !github.event.pull_request.draft &&
      github.event.pull_request.head.repo.full_name == github.repository &&
      github.actor != 'dependabot[bot]'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      # 传递 prompt 后不会检出 PR 的 head，因此自行检出
      - name: Checkout PR head
        uses: actions/checkout@v7
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0

      # （省略将提示词和 Schema 写入环境变量 REVIEW_PROMPT、REVIEW_SCHEMA 的步骤）

      - name: Review with Claude Code
        id: claude
        uses: anthropics/claude-code-action@v1
        env:
          CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1"
        with:
          claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
          github_token: ${{ secrets.GITHUB_TOKEN }}
          prompt: ${{ env.REVIEW_PROMPT }}
          claude_args: |
            --model ${{ vars.PR_REVIEW_MODEL || 'sonnet' }}
            --max-turns 60
            --json-schema '${{ env.REVIEW_SCHEMA }}'
            --allowedTools "Read,Grep,Glob,Task,Agent,Bash(git diff:*),Bash(git log:*),Bash(git show:*),Bash(gh api:*)"

      - name: Save result
        env:
          OUTPUT: ${{ steps.claude.outputs.structured_output }}
        run: |
          [ -n "$OUTPUT" ] || { echo "::error::structured_output 为空"; exit 1; }
          mkdir -p out
          printf '%s' "$OUTPUT" > out/review-result.json

      - uses: actions/upload-artifact@v7
        with:
          name: review-result
          path: out/review-result.json
          retention-days: 7
```

将 `GITHUB_TOKEN` 传递给 `github_token` 后，Action 将跳过获取 GitHub App Token 所需的 OIDC 流程（该流程需要 `id-token: write`）。这里传递的仅是只读权限。

在 `run` 中使用 `structured_output` 时，不要直接通过 `${{ }}` 展开，而应通过 `env` 传递。`${{ }}` 的值会在 Shell 读取之前嵌入脚本字符串中。如果 Claude 的输出包含引号等字符，则可能被作为命令执行。

由于也会在向 PR push 时触发，因此对于同一 PR 的旧执行会通过 `concurrency` 取消。  
此外，虽然在上述示例中省略了，但会将此前已发布的问题作为数据传递给提示词，防止重复发布相同的问题。

`post` 作业下载结果后，通过 App Token 发布。

```yaml:.github/workflows/pr-review.yml
  post:
    needs: review
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      # 不使用 PR 的代码，而使用默认分支上的脚本
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.event.repository.default_branch }}
          sparse-checkout: .github/pr-review
          persist-credentials: false

      - uses: actions/download-artifact@v8
        with:
          name: review-result
          path: out

      - id: app-token
        uses: actions/create-github-app-token@v3
        with:
          app-id: ${{ secrets.GH_APP_ID }}
          private-key: ${{ secrets.GH_APP_PRIVATE_KEY }}
          permission-pull-requests: write
          permission-issues: write

      - name: Post review
        env:
          RESULT_FILE: out/review-result.json
          EXPECT_PR: ${{ github.event.pull_request.number }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
          REPO: ${{ github.repository }}
          RUN_ID: ${{ github.run_id }}
          GH_TOKEN: ${{ steps.app-token.outputs.token }}
        run: bash .github/pr-review/post-review.sh
```

在签发 App Token 后，执行 `post-review.sh` 即完成处理。此脚本会验证接收到的 JSON，并构建汇总内容。然后使用 App Token 向 GitHub API 发送 POST 请求，以发布审查和评论。

传递给 claude-code-action 的提示词和评论 JSON Schema 同样需要创建，并且与 scheduled tasks 的子代理一样，预先放置在审查目标的默认分支中。

### 调用子代理

第一次运行时，尽管调用了子代理，审查的验证结果却变成了空。查看执行日志后，发现 Agent 工具的结果为 `Async agent launched successfully`。从主会话启动的子代理似乎**默认会在后台执行**。主会话仅收到启动通知，未等待结果便返回了最终输出。

即使在提示词中指示“调用”和“等待”，也无法让其等待。因此设置了环境变量 `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` 为 `1`。这样会等待子代理完成后再继续处理。在上面的工作流中，该变量设置在 `claude-code-action` 步骤的 `env` 中。

此外，提示词中将调用子代理的步骤写成不可省略的要求。

## 总结

无论使用哪种方法，都可以实现通过按审查角度划分的子代理进行验证，并以 GitHub App 名义发布。两种方法的差异如下：

| 角度 | GitHub Actions | scheduled tasks |
| --- | --- | --- |
| 架构 | 可仅通过 GitHub Actions 完成 | 分为任务和发布用工作流两部分 |
| 发布路径 | 传递同一次执行的 artifact | 通过 `repository_dispatch` 传递 |
| 执行位置 | GitHub Runner（时间由 GitHub 计费） | Anthropic 云端 |
| 状态 | 常规功能 | research preview |
| 使用额度 | OAuth Token 签发者的额度 | 已关联账户的额度 |

我分别执行了 10 次以上，对比了使用额度消耗和审查准确度。每次审查消耗的使用额度，两种方式都不足 5 小时额度的 1%，准确度也未发现显著差异。因此，选择标准在于架构上的差异。

笔者选择了通过 GitHub Actions 实现的方案，因为它的架构可在单个工作流中完成，发布路径也更简单。scheduled tasks 的优点在于可以不在仓库中放置工作流就进行尝试，但要以 GitHub App 名义发布，最终仍需要结合 Actions 使用。

如果可以接受在使用额度之外付费，并且不需要自定义审查员或发布名义，那么 Code Review 是最方便的方式。如果希望在使用额度内自行决定子代理及发布名义，则可以使用本文介绍的架构。
