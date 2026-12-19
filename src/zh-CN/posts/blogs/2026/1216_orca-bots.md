---
title: 使用 Orca Bots 处理跨多个仓库的任务
author: soonki-chang
date: 2026-12-16T00:00:00.000Z
tags:
  - Orca
  - 生成AI
  - advent2026
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

这是 [is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/)第 16 天的文章。

## 前言

在实现过程中，收到了另一个仓库的审查请求。处理多个仓库时，这种切换每天都会发生。随着开始让 AI 智能体并行承担工作，同时推进的任务也增加了。

我在名为 Orca 的开发环境（ADE）中运行 Codex 等智能体。以前每次处理任务时，我都会打开对应的 Orca 项目，并准备 Git 工作目录（worktree）。如今，包括作业完成后的清理工作在内，我都将这些流程交给 Orca Bots 处理。

![Orca 的整体运作图。接收请求或事件的 Bot 执行工作，人们确认成果。图中展示了设计文档仓库、用于实现和审查的 worktree，以及秘书 Bot 的聊天。](/img/blogs/2026/1216_orca-bots/orca-operations.draw.svg)

## 在仓库之间切换的麻烦

我的团队将一个系统拆分为多个 Git 仓库进行开发。以虚构的库存管理系统为例，界面的代码放在 `inventory-ui` 中，返回库存数据的 API 代码放在 `inventory-api` 中。包含界面和 API 的职责及其协作方式在内的基本设计，则由另一个设计文档仓库管理。

在 Orca 中，我也会为每个仓库创建项目。智能体所参考的信息会限定在完成工作所需的范围内。若是修改 API，参考对象就是 `inventory-api` 的代码，以及与该变更相关的设计文档。这样做的目的是让必要的信息更容易查找，并避免调用方界面的需求混入 API 的实现中。

![为每个仓库创建 Orca 项目。在界面和 API 的开发中，从设计文档仓库中的公共基本设计里，参考与各项工作相关的部分。](/img/blogs/2026/1216_orca-bots/project-layout.draw.svg)

例如，当我正在为库存列表创建仓库选择字段时，同事提交了支持指定仓库的 API Pull Request（PR），并请求我进行审查。

我会保留界面的工作状态，打开 `inventory-api` 的 Orca 项目，并创建用于审查的 worktree。一边与智能体讨论，一边完成审查；结束后清理 worktree，再回到界面的实现工作。

在实际工作中，还会插入其他审查请求以及开发以外的工作。每次都需要切换项目、创建或查找 worktree，这成为了一项负担。

## 将工作交给 Bot

我将 worktree 的准备和清理交给 Bot，并为设计、实现、审查等不同工作决定了相应的委托对象。下一步需要打开的位置，可以从接收请求的 Bot 处进入。

在 Orca 中，Bot 接收请求，负责执行工作的智能体（worker）会在目标 worktree 中运行。即使界面和 API 的审查请求同时到来，也可以从同一个审查 Bot 下打开两项工作。[Orca 官方指南中的工作交接步骤](https://orca.dev/docs/bots#step-in)

![Orca 的界面示意图：审查 Bot 的侧边栏中排列着 API 和界面审查用的 worktree。右侧显示了 API PR 的审查结果。](/img/blogs/2026/1216_orca-bots/orca-screen.png)

*界面示意图使用虚构数据制作。[打开 Orca 官方演示 worktree 的页面](https://orca.dev/docs/bots/open-in-orca.webp)*

## Bot 的职责划分

目前，我将日常工作分为设计、实现、审查和秘书四类。划分得过细，会让人犹豫该委托给谁；将工作过度集中到一个 Bot 中，则会增加每次请求时说明负责范围的麻烦。我会按照工作边界和交付物明确的单位进行划分，例如从设计交给实现的 Issue。

![设计 Bot 创建规格说明和实现 Issue；实现 Bot 接手 Issue 并创建 Draft PR。审查 Bot 调查收到的审查请求，秘书 Bot 确认日程并汇总周报和会议纪要。](/img/blogs/2026/1216_orca-bots/bot-roles.draw.svg)

## 自动化的应用示例

可以为每个 Bot 设置自动化，通过 GitHub 事件或固定时间触发会话开始。

### PR 审查

当 GitHub 上开启了请求我审查的 PR 时，审查 Bot 会创建专用的 worktree，并确认差异和测试结果。我会在 Orca 中发现该请求，并直接打开 Bot 所使用的 worktree 会话。

由于审查用的工作位置已经准备就绪，因此我可以在同一会话中向智能体询问疑问点，或者当场验证运行情况，同时完成审查。PR 关闭后，Bot 会清理没有遗留工作的 worktree。

![从 GitHub 的审查请求开始，经由 Bot 准备专用 worktree、我在同一会话中进行审查，到 PR 结束后的清理流程。](/img/blogs/2026/1216_orca-bots/pr-review.draw.svg)

### 周报草稿

每天晚上，秘书 Bot 会确认次日的日程。如果有例行汇报会，它会收集与我有关的工单和 PR 的进度，以及当周的会议纪要，创建周报草稿。我确认内容、修改必要部分并批准后，周报会共享给团队成员和项目经理。

![以定时执行为起点，确认次日的汇报会，并根据 Issue、PR 等内容起草周报后由我确认的流程。](/img/blogs/2026/1216_orca-bots/weekly-report.draw.svg)

## 结语

自 Bots 发布以来，Orca 对我而言的应用价值显著提升。越是让 AI 智能体并行承担多项工作，掌握哪些工作正在何处推进、何时需要自己确认的负担也就越大。

通过将请求、进度和工作位置集中到 Orca 中，切换窗口的麻烦减少了，也更容易追踪工作的状态。我认为，要让智能体真正服务于日常工作，降低这类人的认知负荷同样十分重要。
