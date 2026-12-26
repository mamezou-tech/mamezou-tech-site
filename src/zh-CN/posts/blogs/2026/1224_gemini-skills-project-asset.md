---
title: 使用 Google Workspace 构建 Gemini 技能共享机制
author: akihiro-ishida
date: 2026-12-24T00:00:00.000Z
tags:
  - Gemini
  - Agent Skills
  - GAS
  - Google Workspace
  - 生成AI
  - advent2026
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

这是 [is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/) 第 24 天的文章。

## 前言

我是敏捷组的石田。

在今年的 Advent Calendar 中，12 月 15 日石原先生发布了《[推荐使用生成式 AI 的“技能”——尝试了使用 Claude Code 的各种创建方式](/blogs/2026/12/15/why-and-how-to-build-agent-skills/)》。技能已经成为充分运用当今生成式 AI 不可或缺的机制。

石原先生的文章主要介绍了面向工程师的 Claude Code，而我作为 Scrum Master，经常有机会思考如何在包含非工程师在内的整个项目中应用 AI。在这种环境下，日常使用的 Google Workspace 上的 Gemini 对大家来说更为熟悉。

当然，Gemini 也可以创建技能，但越是方便的技能，越容易局限于个人或部分团队。无法将其作为整个项目的资产持续积累，这一问题在我的工作现场也能切实感受到。

因此，这次我尝试构建了一套仅使用 Google Workspace 来共享并资产化 Gemini 技能的机制。构建用的 GitHub 仓库和示例网站也已公开，下面一并介绍。

- GitHub 仓库：[mamezou-ishida/gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal)（MIT 许可证）
- 示例网站（演示门户）：[Gemini 技能共享门户（示例）](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec)

## Gemini 应用和 Gemini in Chrome 的技能，以及团队共享面临的挑战

在使用 Google Workspace 的工作环境中，常见的 Gemini 技能大致可分为“Gemini 应用”和“Gemini in Chrome”两类。  
Gemini 应用的技能可在 [gemini.google.com](https://gemini.google.com/) 上使用，其特点是可以通过共享链接安装后使用。  
另一方面，Gemini in Chrome 的技能在浏览器侧边栏中使用，适合需要一边参考当前打开的页面一边工作的场景。此类技能通过在浏览器端注册提示词来使用。

两者供个人使用时都非常便捷，但如果仍完全交由每个人自行管理，并尝试在团队或项目中共享，就会暴露出一些问题。

首先，无法得知谁拥有哪些技能。即使创建了便利的技能，也会一直封闭在个人手中，无法推广给其他成员，最终导致对特定人员的依赖。

此外，如果将共享完全交由成员自行处理，提示词正文、输出示例或参考资料中可能会包含客户信息或个人信息，从而无法维持整体治理。

如果只有工程师，通过 Git 仓库管理技能也是一种有效手段。不过，在包含非工程师在内的整个项目中运营时，Git 操作的门槛不可忽视。  
因此，这次构建了一套仅通过全体成员日常熟悉的 Google Workspace 即可完成的机制。

## “Gemini 技能共享门户”的概述与基本功能

此次公开的机制仅由 Google Drive（共享云端硬盘）、Google 表单、电子表格、Google Chat 和 GAS 这五部分组成。整体运营流程如下。

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 280}}}%%
flowchart LR
  A["成员<br/>创建技能"] --> B["Google 表单<br/>技能化申请"]
  B --> C["官方技能台账<br/>中积累<br/>(Sheets)"]
  C -->|"提交表单<br/>（GAS 触发器）"| D["自动通知至<br/>Google Chat"]
  D --> E["AI 推进团队<br/>审查与<br/>机密信息确认"]
  E -->|"将状态更改为<br/>“公开”"| C
  C -->|"自动联动"| F["GAS Web 应用<br/>官方技能<br/>门户"]
  F --> G["搜索与导入<br/>（跳转至应用 /<br/>复制）"]
```

接下来将介绍各项功能的概要。有关详细字段定义、文件夹运营等细节规范，请参阅 [gemini-skills-portal 的 README](https://github.com/mamezou-ishida/gemini-skills-portal#readme)。

### 共享云端硬盘存储文件夹

为了集中管理技能 ZIP 文件和参考资料，我们在共享云端硬盘下准备了一套按用途划分的文件夹。由于无需将文件保存在个人“我的云端硬盘”中，因此可以避免成员调动或离职后无法访问资料的情况。

```text
Gemini 技能共享/
├── Gemini 官方技能台账                 # 电子表格（执行 setup 时自动移动）
├── Gemini 官方技能化申请表单           # Google 表单（执行 setup 时自动移动）
├── 00_等待审查/                        # 申请者临时存放审查前的技能 ZIP 文件和参考资料
├── 01_技能 ZIP（用于 Gemini 应用）/    # 审批后，由 AI 推进负责人将技能 ZIP 文件移动至此处
└── 02_参考资料/                        # 审批后，由 AI 推进负责人将参考资料移动至此处
```

### 官方技能化申请表单

如果希望将技能登记为项目的官方技能，可以通过 Google 表单提交申请。预设了以下 12 个项目。

- 创建者姓名（必填）
- 所属团队・部门（必填）
- 技能类型（必填）
- 技能名称（必填）
- 类别（必填）
- 用途・希望解决的问题（必填）
- 提示词正文（必填）
- 技能共享链接（用于 Gemini 应用・可选）
- 输出示例（可选）
- 参考资料 URL（可选）
- 备注（可选）
- 申请前确认事项（必填）

各项格式和确认检查项目的详细内容已汇总在仓库中。

### 官方技能台账与 Google Chat 通知

表单回复会自动积累到电子表格中的官方技能台账。同时，GAS 的表单提交触发器会运行，并向 Google Chat 发送通知。这样可以防止申请在未被注意到的情况下被搁置，或遗漏审查。需要注意的是，Chat 通知为可选设置，如需使用，必须创建并登记 Incoming Webhook。

### 审查・审批流程

收到申请后，AI 推进团队会确认提示词正文、输出示例和参考资料中是否包含机密信息或个人信息。如果没有问题，只需将台账中的公开状态切换为“公开”，内容便会反映到门户网站中。

### 技能共享门户网站

作为 GAS Web 应用运行的门户网站中，只会自动显示在台账中标记为“公开”的技能。成员可以通过关键词搜索或筛选查找所需技能，只需点击一个按钮，即可跳转到安装页面或复制提示词并开始使用。

实际界面和使用体验可通过 [Gemini 技能共享门户（示例）](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec) 查看。需要注意的是，由于使用的是示例数据，未放置 ZIP 文件等内容，因此无法实际添加技能。

## 部署到自己的环境

以上介绍的机制可通过 [gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal) 的代码，构建到自己的 Google Workspace 或个人 Google 账号中。只需执行一次初始设置，即可完整创建文件夹结构、申请表单、官方技能台账和通知触发器。不过，如果未指定存储位置，或者使用个人账号，相关内容会创建在“我的云端硬盘”下。因此，如需在共享云端硬盘中运营，则需要具备相应的 Google Workspace 环境和权限。此外，门户网站的发布需要另行部署 Web 应用，Chat 通知则需要另行注册 Webhook。

提供了两种部署方式：除了使用 `clasp` 从 CLI 进行设置的方法外，也支持不使用 Node.js、仅在浏览器中通过复制粘贴进行部署的手动步骤。因此，即使平时不使用 CLI 的人也可以轻松尝试。

门户网站的标题、类别列表、共享云端硬盘的存储目标文件夹 ID 等，只需修改 `src/Config.gs` 中的设置即可调整。有关具体的设置命令和部署步骤，请参阅 [gemini-skills-portal 的 README](https://github.com/mamezou-ishida/gemini-skills-portal#readme)。

## 构建时选择的技术与工具

### 选择 GAS 而非 Google Workspace Studio 的原因

作为在提交表单时发送通知等自动化手段，Google Workspace Studio 也曾是候选方案之一。  
不过，考虑到这是需要在整个项目中持续运营的基础设施，最需要重视的是稳定性。  
因此，最终得出的结论是，采用熟悉且更容易掌握其行为的 GAS 最为合适。

### 使用 Google 的 Antigravity 进行实现

门户网站（Web 应用）和设置处理的实现使用了 Google 的 Antigravity。  
我本职并非开发工程师，但得益于一边与 AI 讨论一边推进，成功将一整套完全基于 Google Workspace 的机制落地。  
在为团队推广 AI 应用的基础设施建设本身也使用 AI，是一次相当有趣的体验。

## 结语

这次介绍了一套仅使用 Google Workspace 即可完成的 Gemini 技能共享机制。  
通过使用表单统一申请入口，并建立审查与公开管理机制。  
此外，通过让成员可以从门户网站轻松搜索和使用技能，也更容易将个人的实用技巧积累为项目资产。

希望能为“Git 管理门槛较高，但希望在整个团队中共享技能”的工作现场提供参考。  
详细规范和部署步骤已汇总在仓库中，感兴趣的朋友欢迎尝试。

- GitHub 仓库：[mamezou-ishida/gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal)（MIT 许可证）
- 示例网站（演示门户）：[Gemini 技能共享门户（示例）](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec)

今后，我也希望持续改进发布后的运营方式，例如了解哪些技能实际被频繁使用，以及定期梳理过时的技能等。
