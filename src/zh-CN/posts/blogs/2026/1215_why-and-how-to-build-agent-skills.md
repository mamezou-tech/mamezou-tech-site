---
title: 推荐使用生成式AI的“技能”——用 Claude Code 尝试各种创建方式
author: kenta-ishihara
date: 2026-12-15T00:00:00.000Z
tags:
  - Agent Skills
  - 生成AI
  - Claude Code
  - advent2026
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

这是 [is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/) 第 15 天的文章。

## 前言

拜托了，BK Japan，请务必重新发售 BigBet。

:::info

BK Japan：指汉堡连锁店“Burger King”的日本法人（由 BK Japan Holdings 运营）。

BigBet：Burger King 于 2023 年 3 月 17 日作为“赌上公司命运的一场豪赌”推出的汉堡。它由两块炭火烤制的 100% 牛肉饼、两片切达奶酪，以及专为该产品新开发的特制极光酱组合而成，是一道绝佳美味（据说原本是为了与麦当劳的巨无霸竞争而推出的）。在 2025 年左右，它不知不觉从官方网站的菜单中消失了（为什么……）。

:::

大家好，我是石原。最近，在工作现场使用生成式 AI 的机会显著增加了吧。不仅是个人使用，在团队开发中，我想大家也常常会希望让 AI Agent 自动执行固定流程的工作，或是将项目中的领域知识方便地共享给 AI。

这时非常有用的就是“技能（Agent Skills）”。它原本是 Anthropic 为 Claude 创建的机制，如今已经成为开放的标准规范。GitHub Copilot、OpenAI Codex、Cursor 等许多生成式 AI 工具都可以使用它。本文将介绍技能究竟是什么、可以用于哪些场景，并以 Claude Code 为例，尝试几种创建技能的方式。

本文面向以下读者：

- 已经开始使用生成式 AI 工具（Claude Code、Copilot、Codex 等），但还没有接触过技能的人
- 已经厌倦反复编写相同提示词的人
- 想要创建技能，但觉得从零开始写 SKILL.md 很麻烦的人

（本文基于截至 2026 年 12 月的信息。生成式 AI 相关更新很快，也请同时查阅官方文档以获取最新信息。）

## 什么是生成式 AI 的“技能”

技能是一种用于向生成式 AI Agent 教授“特定工作的做法”或“专业知识”的机制。内容非常简单：只要有一个包含名为 `SKILL.md` 的 Markdown 文件的文件夹，它就是一个技能。

简单来说，就是“将每次都要粘贴到聊天中的操作手册或资料保存为文件，随时放在那里”的感觉。

### 最初是 Claude 的功能，如今是开放标准

技能最初是 Anthropic 在 2025 年 10 月作为面向 Claude 的功能（Agent Skills）发布的。随后在 2025 年 12 月，它作为开放标准规范公开（[agentskills.io](https://agentskills.io)）。此外，在 2026 年 10 月，它和 MCP 一样被捐赠给 Linux Foundation 旗下的 Agentic AI Foundation（AAIF）。

根据 Anthropic 的公告，截至 2026 年 10 月，ChatGPT、Cursor、GitHub Copilot 等超过 70 种 Agent 产品已经支持技能。如今技能的一大特征是：一次创建的技能可以在多个工具中复用（减少了为每个工具重新编写配置文件之类的麻烦）。

### 技能的机制（渐进式加载）

技能最重要的一点是：在需要之前，不会加载其内容。该规范将其称为“Progressive disclosure（渐进式披露）”，按以下 3 个阶段加载：

1. 启动时：仅加载所有技能的 name 和 description（每个技能约 100 个 Token）
2. 当工作内容与 description 相符时：加载 SKILL.md 的正文
3. 在需要时：加载或执行脚本、参考资料等辅助文件

因此，即使放入很多技能，在不使用时也几乎不会产生消耗（这与将所有内容都写在始终会被加载的配置文件中不同）。

### SKILL.md 的编写方式（通用规范）

通用规范中必需的只有前置元数据中的 `name` 和 `description` 两项。

:::info

前置元数据（front matter）是指写在 Markdown 文件开头、夹在 `---` 和 `---` 之间的文件自身信息（元数据）。内容采用 `键: 值` 的 YAML 格式编写。它与正文分开，因此工具即使不读取正文，也可以仅从这里提取名称和说明。除了技能外，它也常用于编写博客文章的标题、日期和标签。

:::

```markdown
---
name: (技能名称)
description: (技能做什么、何时使用)
---

## 步骤
(可自由编写操作步骤和注意事项)
```

- `name`：仅允许小写英数字和连字符，64 个字符以内。需要与文件夹名称一致
- `description`：1,024 个字符以内。同时写明“做什么”和“何时使用”

文件夹结构如下，除 SKILL.md 外其余均为可选项。

```text
my-skill/
├── SKILL.md      # 必需：元数据＋指示
├── scripts/      # 可选：要执行的脚本
├── references/   # 可选：参考资料
└── assets/       # 可选：模板等
```

正文没有固定的写法，但建议将 SKILL.md 控制在 500 行以内，详细资料则拆分到 `references/` 等目录中。

### 主要工具中的技能存放位置

格式是通用的，但存放技能的位置会因工具而略有不同（截至 2026 年 12 月）。

| 工具 | 项目 | 个人 |
| --- | --- | --- |
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| GitHub Copilot | `.github/skills/`、`.claude/skills/`、`.agents/skills/` | `~/.copilot/skills/`、`~/.agents/skills/` |
| OpenAI Codex | `.agents/skills/` | `~/.agents/skills/` |

GitHub Copilot 也会读取 `.claude/skills/`，因此为 Claude Code 创建的技能可以直接在 Copilot 中使用。

## Claude Code 中的技能

接下来，将以 Claude Code 作为生成式 AI 的示例来了解技能。在 Claude Code 中，只要将操作流程和指示写入名为 `SKILL.md` 的 Markdown 文件，并放置在指定位置，Claude 就会在判断有需要时自动加载它。此外，也可以通过 `/技能名` 主动调用。

### 与 CLAUDE.md 和斜杠命令的区别

- CLAUDE.md：每次都会被加载。用于编写项目的前提条件和“事实”
- 技能：仅在需要时加载。用于编写“流程”和“做法”
- 自定义斜杠命令（`.claude/commands/*.md`）：目前已经整合到技能中。现有的命令文件仍然可以继续运行，但如果希望附带辅助文件，推荐迁移到技能中

官方文档中也提到，当“反复将相同指示粘贴到聊天中”时，或当“CLAUDE.md 的部分内容开始不再是事实而变成流程”时，就是将其技能化的时机。

### SKILL.md 的内容

在 Claude Code 中，除了通用规范中的 name 和 description 外，还可以使用 Claude Code 特有的字段。最小配置如下所示。

```markdown
---
name: meeting-minutes
description: 将会议笔记整理为团队的会议纪要格式
disable-model-invocation: true
---

请按照以下步骤，将粘贴的会议笔记整理为会议纪要。
※ 不要通过推测补充笔记中没有写到的内容，不明确的地方请标记为“待确认”

## 步骤
1. 从笔记中提取“决定事项”“待办事项（负责人、截止日期）”“下次会议前的任务”
2. 细节沟通仅保留要点
3. 按以下格式汇总

## 会议纪要格式
### 会议名称、时间、参与者
### 决定事项
### 待办事项（负责人／截止日期）
### 下次会议前的任务
```

常用的前置元数据字段如下。

- `name`：通过 `/` 调用时的名称（在 Claude Code 中可省略。省略时使用目录名）
- `description`：技能做什么、何时使用。Claude 会根据这里来判断是否使用该技能（最重要）
- `disable-model-invocation: true`：禁止 Claude 自动调用，仅允许通过 `/name` 运行（适用于部署等有副作用的工作）。省略时默认值为 false，除了可通过 `/name` 调用外，当 Claude 判断请求内容符合时也会自动调用
- `when_to_use`：补充说明在何种请求下使用
- `user-invocable: false`：不显示在 `/` 菜单中，将其设为仅由 Claude 自动使用的技能（适用于业务知识、规范等用户没有必要直接调用的背景知识）。省略时默认值为 true
- `allowed-tools`：执行技能时无需确认即可使用的工具

### 放置位置

| 位置 | 路径 | 生效范围 |
| --- | --- | --- |
| 个人 | `~/.claude/skills/<技能名>/SKILL.md` | 自己电脑上的所有项目 |
| 项目 | `.claude/skills/<技能名>/SKILL.md` | 该仓库（提交后可在团队中共享） |
| 插件 | `<插件>/skills/<技能名>/SKILL.md` | 启用了该插件的环境 |

希望在团队中复用的内容可以放在项目中并提交，个人专用的内容则放在个人文件夹中，这样进行区分会比较合适。

## 可以用于哪些场景

让生成式 AI“每次都要解释相同内容的工作”或“每次都要提供相同资料的工作”，大多都可以做成技能。用途大致可以分为“流程型”和“知识型”两种类型，这样更容易整理。

※“流程型”和“知识型”并非官方称呼，而是本文中的叫法。Claude Code 的官方文档中，分别称为“Task content”和“Reference content”。

### 类型 1：流程型（任务）技能

这是教授“这项工作请按照这个流程做”的类型。适用于希望让固定流程的工作每次都以相同质量完成的场景。

用途示例如下：

- 按照团队规则编写提交信息和 Pull Request 说明
- 使用固定视角的检查清单进行 Pull Request 自审
- 按固定格式汇总周报和工作报告
- 每次以相同方式执行测试数据创建和环境搭建流程
- 仅在输入 `/deploy` 时执行部署等有副作用的工作

流程型是较常主动调用使用的类型。例如，如果是让 AI 按照团队规则编写提交信息和 Pull Request 说明的技能，大致如下。因为只需在输入 `/commit-message` 时运行，所以在 Claude Code 中添加 `disable-model-invocation: true`。这样一来，AI 就不会擅自执行。

```markdown
---
name: commit-message
description: 根据已暂存的更改，创建符合团队规则的提交信息和 Pull Request 说明
disable-model-invocation: true
---

请按照以下规则创建提交信息和 Pull Request 说明。
※ 不要执行提交或推送，仅提供文案建议

## 步骤
1. 使用 `git diff --staged` 确认更改内容
2. 根据更改内容创建提交信息和 Pull Request 说明

## 提交信息规则
- 第一行采用“类型: 概要”格式，限制在 50 个字符以内（类型为 feat / fix / refactor / docs / test 之一）
- 第二行留空，从第三行开始写明更改原因
- 使用日语编写

## Pull Request 说明格式
### 概要
### 更改内容
### 验证情况
### 审查要点
```

### 类型 2：知识型（参考）技能

这是教授“在处理这个领域的工作时，请了解这些内容”的类型。它并不提供流程，而是提供可应用于工作的规范和领域知识。

用途示例如下：

- 公司内部的编码规范、命名规则和设计模式
- 业务术语表
- 表定义和代码值列表
- 系统机制和外部 API 规范

在 SI 项目现场，我认为这种类型发挥作用的场景也很多。可以理解为将新人加入项目时所使用的资料，同样提供给 AI。

知识型通常不是由自己主动调用，而是 AI 在相关工作中自动加载。Claude Code 中添加 `user-invocable: false` 后，就可以让它不显示在 `/` 菜单中，只供 Claude 使用。

```markdown
---
name: order-domain
description: 订单管理系统的业务术语和表定义。在读写订单、发货、开票相关代码时使用。
user-invocable: false
---

## 术语
- 订单：客户订单已经确认的状态（不同于受理。受理是临时登记状态）
- 发货：...

## 详细资料
- 表定义请参阅 [references/tables.md](references/tables.md)
- 代码值列表请参阅 [references/codes.md](references/codes.md)
```

创建知识型技能时的要点如下：

- 如果资料较多，SKILL.md 中只写概要和目录，详细内容拆分到 `references/` 中（由于只会读取必要的文件，可以节省上下文）
- 在 description 中具体写明“在哪些工作中使用”。知识型如果没有被调用就没有意义，因此这一点比流程型更重要
- 对于频繁变化的数据（例如数据库中的内容），与其抄写到技能中，不如通过 MCP 等方式按需获取。技能中应放入规范、规则、术语和机制等不太变化的知识

### 使用场景的区分参考

|  | 流程型（任务） | 知识型（参考） |
| --- | --- | --- |
| 教授的内容 | 工作的做法 | 应用于工作的知识 |
| 主要调用方式 | 自己主动调用（`/技能名`） | AI 自动加载 |
| 示例 | 提交、审查、周报 | 规范、业务术语、系统规格 |
| Claude Code 中的配置示例 | `disable-model-invocation: true` | `user-invocable: false` |

当然，也可以在一个技能中同时放入流程和知识（例如“请按照此规范，使用这个流程进行审查”等）。

此外，创建技能时编写的脚本和参考资料也可以放在与 SKILL.md 相同的文件夹中。能够将“操作手册＋工具箱”一起提供，也是其方便之处。

接下来将以 Claude Code 为例介绍技能的创建方式。顺带一提，OpenAI Codex 中也内置了“创建技能的技能”（`$skill-creator`），其他工具也可以采用类似的创建方式。

## 创建方式 1：手动编写 SKILL.md

首先是基础的创建方式。只需要创建目录并放入 SKILL.md 即可。

```bash
mkdir -p ~/.claude/skills/<技能名>
```

在创建的文件夹中保存 SKILL.md（内容请参阅前文的“SKILL.md 的内容”）。之后启动 Claude Code，并通过以下任一方式确认运行情况。

1. 进行相关对话（确认 Claude 是否会自动使用技能。添加了 `disable-model-invocation: true` 的技能不会被自动调用）
2. 执行 `/<技能名>`（直接调用）

手动编写的优点是可以让内容完全原创。另一方面，需要自行考虑 description 的写法和结构，因此并不太推荐这种创建方式。

## 创建方式 2：使用用于创建技能的技能（skill-creator）

对于觉得“手写技能太麻烦……”的人，推荐 Anthropic 官方的“skill-creator”。正如名称所示，它是一个用于创建技能的技能。

### 安装

启动 Claude Code 后，执行以下命令。

```text
/plugin install skill-creator@claude-plugins-official
```

※ 如果显示 `Marketplace "claude-plugins-official" not found`，表示尚未注册 Marketplace。请先执行 `/plugin marketplace add anthropics/claude-plugins-official`，然后再次安装。

### 试用一下

安装完成后，只需像平常一样提出请求即可。

```text
请使用 skill-creator 创建一个告诉我今天天气预报的技能。我想知道的内容包括：1. 雨会在几点到几点之间下 2. 气温是暖和还是寒冷 3. 其他特别事项（是否发布了警报或注意报）。
```

随后，skill-creator 会按照如下流程推进：

1. 询问希望它执行什么工作、何时使用、输出格式等
2. 创建 SKILL.md 草稿
3. 准备测试用提示词，比较实际使用技能和不使用技能时的结果
4. 根据结果改进 SKILL.md 和 description

![截图：使用 skill-creator 创建 skill 1](https://i.gyazo.com/99f25e3d27d1e69330cf58c37a8bee6e.png)
![截图：使用 skill-creator 创建 skill 2](https://i.gyazo.com/f4f5b00bae4a8ddf4f07bb80a96e1f56.png)

我个人很感谢的一点是，它并非创建完就结束，而是还会进行“评估”。它会针对每个测试用例通过子 Agent 执行并判定是否通过，还会确认 description 是否按预期触发（是否会对不希望触发的请求发生误触发），并提出修改建议。如果对已有技能提出“请评估这个技能”的请求，它同样会进行评估。

（如果运行全部评估，会消耗相当的时间和 Token，因此对于简单的技能，我认为只创建就足够了。）

## 创建方式 3：从会话交互中技能化

我个人认为这是最实用的方法。

流程很简单：首先正常地使用 Claude Code 进行工作。在过程中一边纠正“不是这样，应该那样做”，一边指示“请按这个顺序做”，完整地将工作完成一次。然后，最后这样请求：

```text
将刚才的交互制作成技能
```

如果已经安装了 skill-creator，它会从对话历史中提取使用过的工具、工作顺序、自己在过程中修改的内容、输入输出格式等，并且只会询问缺失的部分。与从零开始说明“想要什么样的技能”相比，可以直接将实际完成的工作形成技能，因此返工较少。

我认为诀窍大致如下：

- 过程中的修正指示尤其重要，因此不要客气，先修改好再将其技能化（例如“务必使用日语”“最后再执行测试”等）
- 不要在同一个会话中混合多个工作（只做希望技能化的工作）
- 务必确认生成后的 SKILL.md 内容（有时会写入仅限当时使用的信息）

## 创建方式 4：通过展示屏幕操作来教授

如果希望将“浏览器或应用程序中的操作流程制作成技能”，也可以通过展示屏幕来教授。

### Claude 桌面应用的“Record a skill”

Claude 的桌面应用中提供名为“Record a skill”（日语界面显示为“Skillsを記録”）的功能。只需在录制屏幕的同时进行操作，并用语音说明，Claude 就会根据这些内容自动创建技能。特别推荐用于将日常重复的杂务制作成技能。

这次我在 Windows 版桌面应用中进行了尝试。

1. 点击桌面应用输入栏左下角的“＋”按钮，然后点击“记录 Skills”

![截图：“＋”菜单中的“记录 Skills”](https://i.gyazo.com/2b30a946d39f4a50950e6d065fb20a61.png)

2. 点击对话框中的“Start recording”

![截图：开始录制对话框](https://i.gyazo.com/5c647f7366124e17607bb571611f5875.png)

3. 一边操作屏幕，一边用语音说明自己在做什么、为什么这样做
4. 停止录制后，技能就会被创建

![截图：技能创建完成](https://i.gyazo.com/b772db11e18304c792cfce5b3967d7c2.png)

5. 点击一次“保存”按钮，即可确认所创建技能的内容。如果有希望修改的地方，可以直接在会话中指出
6. 再次点击“保存”按钮后，技能将被保存

录制期间，屏幕上显示的一切都会被记录，因此请注意不要显示密码等机密信息（例如生产环境的管理后台，不小心录进去会很可怕）。语音说明可以将仅从屏幕无法理解的内容，例如“为什么跳过这个步骤”“根据什么标准进行选择”等传达给 Claude，因此不要害羞，多说出来会形成更好的技能。

※ 官方帮助文档中截至 2026 年 12 月写着“适用于 Mac 版 Cowork、Pro／Max／Team 套餐”，但我手头的 Windows 版桌面应用中也可以使用。根据环境或套餐不同，可能有时不会显示。

## 创建方式 5：从 CLAUDE.md 或斜杠命令逐步演化

最后，是从已有内容创建技能的方法。与新写一些内容相比，实际上这可能是最轻松的方式。

### 将 CLAUDE.md 中的“流程”拆分为技能

随着 CLAUDE.md 逐渐完善，其中往往会不知不觉增加“进行 XX 时请按照此流程”的描述。CLAUDE.md 每次都会被加载，因此将这些流程迁移到技能中更能节省上下文。执行 `/doctor` 时，有时它也会建议将 CLAUDE.md 的内容迁移到技能中。

### 将斜杠命令迁移为技能

像 `.claude/commands/deploy.md` 这样的现有命令文件，只需迁移到 `.claude/skills/deploy/SKILL.md`，就可以作为技能使用。调用方式（`/deploy`）不会改变。优点是可以将脚本等辅助文件一起放置。

### 参考公开的技能

也推荐参考 Anthropic 公开的技能（例如 GitHub 上的 anthropics/skills）以及插件 Marketplace 中的技能，再针对自己进行定制。不过，他人创建的技能有时会执行脚本，因此请确认内容后再使用。

## 逐步完善技能的诀窍

这里汇总一下我尝试创建各种技能后，认为需要注意的要点。

1. 首先考虑“是否真的需要技能”：一次性的工作，或每次做法都会变化的工作，即使做成技能也不会有使用机会。只需用提示词说一句就能解决的内容、作为必须始终遵守的前提在 CLAUDE.md 中写一行就足够的内容、可以通过脚本或 hooks 机械化处理的内容，都不需要使用技能。
1. description 至关重要：Claude 会查看 description 来判断是否使用技能。请使用用户实际可能会说出的措辞，写明“做什么”和“在什么情况下使用”。Claude Code 技能列表中显示的是 description 和 `when_to_use` 合计的前 1,536 个字符。如果技能很多，说明本身也可能被省略，因此重要内容要写在开头。另外，通用规范的 description 上限为 1,024 个字符，如果也要在其他工具中使用，应按这个限制来写。
1. 一个技能只做一项工作：与其创建一个无所不能的巨大技能，不如创建多个小型技能，更容易组合使用。
1. 保持 SKILL.md 简短：官方建议控制在 500 行以内。详细资料拆分到单独文件（例如 `reference.md`）中，再从 SKILL.md 链接过去，这样只会在需要时读取。
1. 有副作用的工作应手动调用：部署、删除数据等不希望被擅自执行的操作，请设置 `disable-model-invocation: true`。
1. 绝对要遵守的规则交给 hooks：技能本质上只是对 Claude 的请求，因此偶尔可能不会遵守。希望每次都必定执行的检查，通过 hooks 机制化才更可靠。
1. 定期整理：技能过多时，仅列表本身就会占用上下文。可以使用 `/skill-doctor` 检查未使用的技能。
1. 创建时使用聪明的模型，测试时使用实际要用的模型：整理流程和区分 description 的写法需要推理能力。因此，在创建技能时使用 Opus 等较聪明的模型，返工会更少。另一方面，官方最佳实践建议“技能效果取决于模型，因此应在所有计划使用的模型上进行测试”。即使在 Opus 上运行良好，也可能在 Haiku 上说明不足……因此也应至少在平时使用的模型上试一次。

如果技能没有被正常调用，可以询问“请展示可用技能的列表”，确认它是否出现在列表中。可以通过 `claude plugin validate ~/.claude/skills` 确认前置元数据的写法是否正确。

## 结语

这次围绕生成式 AI 的“技能”，介绍了基础机制，以及以 Claude Code 为例的各种创建方式。

首先，在撰写本文的过程中我反复感受到，Claude Code 的官方日语文档极其充实，而且易于阅读，真的非常值得感谢。借此机会表达我的谢意。

本文写了很多关于技能的内容，但即使没有技能，如今的模型对于一般性问题也能给出大约 80 分的回答。我认为，在具备“这个技能真的有必要吗”这一视角的基础上，再去创建和使用技能是很重要的（同时也需要定期维护）。

## 参考资料

- [使用技能扩展 Claude（Claude Code 官方文档）](https://code.claude.com/docs/ja/skills)
- [skill-creator（anthropics/claude-plugins-official）](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/skill-creator)
- [在 Claude Cowork 中记录技能（Claude changelog）](https://claude.com/ja/changelog/record-a-skill)
- [如何创建自定义技能（Claude 帮助中心）](https://support.claude.com/ja/articles/12512198-how-to-create-custom-skills)
- [创建技能的最佳实践（Claude 官方文档）](https://platform.claude.com/docs/ja/agents-and-tools/agent-skills/best-practices)
- [Agent Skills（agentskills.io）](https://agentskills.io)
- [Agent Skills Specification](https://agentskills.io/specification)
- [Donating Agent Skills to the Agentic AI Foundation（Anthropic）](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation)
- [Agent 技能（GitHub Docs）](https://docs.github.com/ja/copilot/concepts/agents/about-agent-skills)
- [Build skills（ChatGPT / Codex）](https://learn.chatgpt.com/docs/build-skills)
