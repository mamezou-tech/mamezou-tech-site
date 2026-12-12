---
title: 想用自制 Web UI 与 Claude Code 对话，于是试用了 mod
author: kiyohito-ito
date: 2026-12-10T00:00:00.000Z
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags:
  - Claude Code
  - mods
  - AIエージェント
  - 生成AI
  - advent2026
image: true
translate: true

---

这是 [is 开发者网站 2026 年圣诞日历](/events/advent-calendar/2026/)第 10 天的文章。

大家好，我是数字架构事业部的伊藤。

前些天，我使用名为 [AI-DLC](https://github.com/awslabs/aidlc-workflows) 的工具，让它为一个我完全不了解内部结构的现有应用添加了上传 Excel 并登记明细的功能。从前端到后端，大约 3 小时就完成了，令我非常感动！

开发工作可以交给 AI 智能体。因此，人们确认 AI 智能体所产出内容的工作也在增加。例如，审查 AI 智能体创建的 PR。在 GitHub 的 PR 中，只要对某一行添加评论，就能明确是在讨论哪里；但交流会变成审查评论的来回往复。使用终端中的 Claude Code 虽然可以通过对话提问，但每次都必须说明是哪个文件的哪一行。无论哪一种方式，我都觉得不太方便交流。

由于苦恼于在终端中审查，我也尝试了用于审查 AI 智能体更改的 [hunk](https://github.com/modem-dev/hunk)。hunk 是一款很方便的工具，能够在终端中读取差异，并在行旁边并排显示 AI 智能体的注释。不过，它只能处理已更改的差异，不适合我希望一边和 AI 对话一边推进工作的使用方式，因此很快就不再使用了。

这时我想到：如果能从终端中的对话启动适合当前工作的 Web UI，并在同一段对话中进行交流，会怎么样呢？可以在 Web UI 中选择某一行并提问，理解后直接请求“修复”。

![在 Web UI 中提问的内容会进入终端 Claude Code 的对话中，之后只需从 Web UI 请求“修复”，AI 就会修复该行](/img/blogs/2026/1210_ui-agent/same-conversation.svg)

如果能做到这一点，审查应该会轻松很多。搜索后发现，能够通过 Web UI 审查 AI 智能体计划和代码的 [Plannotator](https://github.com/backnotprop/plannotator) 连接了 Web UI 与终端对话。我参考了 Plannotator 实现连接的部分。

Claude Code 这个 AI 智能体基于截至 2026 年 11 月 19 日的信息进行了调研和试验。另一个 AI 智能体负责查找错误，我也进行了大致审阅。采用时请务必在您自己的环境中验证。

## 需要实现什么？

我想实现的是让 Web UI 和终端中的 Claude Code 查看同一个对话。为此，我认为 Web UI 需要能完成以下 6 件事。

1. [从 Web UI 与 Claude Code 对话](#1-从-web-ui-与-claude-code-对话)
2. [从 Claude Code 操作 Web UI](#2-从-claude-code-操作-web-ui)
3. [从 Claude Code 在 Web UI 中提问](#3-从-claude-code-在-web-ui-中提问)
4. [即使 Claude Code 正在工作，也回复其他问题](#4-即使-claude-code-正在工作，也回复其他问题)
5. [从 Web UI 执行压缩或清除](#5-从-web-ui-执行压缩或清除)
6. [让输入按键（发送和换行）与 Claude Code 保持一致](#6-让输入按键发送和换行与-claude-code-保持一致)

作为支撑这些功能的机制，还需要以下 4 项。

7. [将请求与提示词对应起来](#7-将请求与提示词对应起来)
8. [将问题与回答对应起来](#8-将问题与回答对应起来)
9. [防止滥用](#9-防止滥用)
10. [进行分发](#10-进行分发)

我试着制作了一个用于审查 PR 的 Web UI。在终端输入 `/pr-review` 后，会启动 Web UI 服务器并显示 URL。在浏览器中打开该 URL 即可使用。选择差异中的行并提问后，终端对话中的 AI 会高亮依据行并作答。PR 是 Claude Code 创建的虚构仓库示例，是一项为 HTTP 客户端添加重试功能的简短更改。下文中，将针对每行的问题与回答的交互称为线程。

![制作的 PR 审查 Web UI。关于差异行的线程中排列着问题、回答和依据行，右侧还有询问整个 PR 的区域](/img/blogs/2026/1210_ui-agent/web-ui.svg)

接下来将依次介绍如何在这个 Web UI 中实现这 10 项功能。

## 1. 从 Web UI 与 Claude Code 对话

我研究了如何将 Web UI 中询问的内容（以下简称“请求”）加入终端当前的对话。能够实现这一点的只有 mod 和 channels。

mod 是一种通过放入插件中的 JavaScript 或 TypeScript 代码来修改 Claude Code 外观和行为的机制。从 Claude Code v2.1.287 开始，无需任何配置即可使用（[Mods overview](https://code.claude.com/docs/en/plugins/mods/overview)）。

![来自 Web UI 的请求，通过 mod 会进入用户正在终端中使用的当前对话；而使用 Agent SDK 或 claude -p 时，则会进入服务器启动的另一个对话](/img/blogs/2026/1210_ui-agent/choices.svg)

其他方法未采用，原因如下。

| 方法 | 未使用的原因 |
|---|---|
| <span style="white-space:nowrap">[channels](https://code.claude.com/docs/en/channels-reference)</span> | 一种从 MCP 服务器向正在运行的对话发送事件的机制。由于处于 research preview 阶段，自建的 channel 每次启动都需要批准。如果 AI 不调用回复工具，回答就不会返回到 Web UI。 |
| <span style="white-space:nowrap">[Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)</span> | 一个从自己的程序中运行与 Claude Code 相同智能体的库。服务器会启动另一个对话，因此 Web UI 的请求不会进入终端对话。 |
| <span style="white-space:nowrap">[`claude -p`](https://code.claude.com/docs/en/headless)</span> | 以非交互方式运行 Claude Code 的命令。和 Agent SDK 一样会创建另一个对话，因此 Web UI 的请求不会进入终端对话。 |
| <span style="white-space:nowrap">[MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview)</span> | 一种 MCP 扩展，由 AI 应用渲染 MCP 服务器返回的 Web UI。由于 Claude Code 不支持它，无法显示 Web UI。 |

在 Web UI 与 mod 之间，会在本地运行一个小型服务器。该服务器负责提供 Web UI，并传递请求和回答。一次交互的流程如下。

![一次交互的流程。Web UI 的问题通过服务器和 mod 进入当前对话，AI 给出的依据行和回答再通过同一路径返回并显示在 Web UI 中](/img/blogs/2026/1210_ui-agent/flow.svg)

mod 的代码是一个拥有名为 `register` 的函数的 TypeScript 或 JavaScript 文件。Claude Code 加载 mod 时会调用一次该函数。mod 在该函数中注册希望在哪个时机调用哪个函数。例如，以下时机：

- 输入斜杠命令时（`command.run`）
- AI 调用工具时（`tool.call`）
- AI 开始回答一个请求时（回合开始，`turn.start`）
- AI 结束回答时（回合结束，`turn.complete`）

注册的函数称为钩子。钩子通过参数 `$` 使用 Claude Code 的功能。`$` 是从 mod 使用 Claude Code 的入口（[Use the mods API](https://code.claude.com/docs/en/plugins/mods/api)）。

原型 mod 会在输入 `/pr-review` 时触发的钩子中启动服务器，并开始获取请求。

```ts
// plugin/hooks/register.ts（摘录）
export const register = (on) => {
  on('command.run', { command: 'pr-review' }, async ($, e) => {
    // （启动服务器。中略）
    void poll($)   // 开始获取请求
    return { text: `页面 URL（请在浏览器中打开）：${url}` }
  })
}
```

从 mod 向服务器获取请求的方式与 Plannotator 相同。服务器会在没有请求到达前最多暂停 15 秒响应（长轮询），mod 每次收到响应后就继续获取下一条。HTTP 请求通过 mod 的功能 `$.http.fetch` 发送。

```ts
// plugin/hooks/register.ts（摘录）
async function poll($) {
  while (/* 直到 /clear 等操作开始新的循环 */) {
    const r = await $.http.fetch(`${base}/bridge/poll`, { method: 'POST', headers: await headers($), body: '{}' })
    const { messages } = JSON.parse(r.text || '{}')
    for (const m of messages ?? []) {
      if (m.command === 'answer') await answer($, m.params ?? {})
      else if (m.command === 'compact') void compact($)
      else if (m.command === 'clear') void clear($)
    }
  }
}
```

在 Web UI 中询问的内容也会原样保留在终端对话中。

下面的画面展示了在 Web UI 中询问第 24～28 行后，该请求刚进入终端对话时的状态。

![在 Web UI 的线程中提出的问题，作为请求进入了终端对话](/img/blogs/2026/1210_ui-agent/web-1-conversation.png)

## 2. 从 Claude Code 操作 Web UI

AI 会在 Web UI 中高亮作为回答依据的行，并将其作为依据列在线程中。下面的画面是将第 10 行作为依据并高亮显示的 Web UI。

![AI 所示的依据第 10 行被高亮显示，并作为依据列在线程中](/img/blogs/2026/1210_ui-agent/web-2-operate.png)

mod 可以添加 AI 能够调用的工具（`$.tool.register`）。AI 会像调用 Read 和 Bash 一样调用这些工具，而 mod 会在其中操作 Web UI。在原型中，添加了用于在 Web UI 中高亮依据行的工具 `pr_show`。AI 会使用 `pr_show` 逐一高亮作为依据的行。每次调用工具时，mod 都会创建面向 Web UI 的事件，并通过 HTTP POST 发送到服务器。服务器通过 [SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events) 将事件推送到 Web UI。SSE 是一种服务器可以在一条 HTTP 连接中持续向浏览器发送数据的机制。因此，即使是一个问题，也会多次收到事件。

![针对一个问题，AI 每推进一步，Web UI 就会收到事件。返回多少次、返回什么内容，由 AI 按照技能决定](/img/blogs/2026/1210_ui-agent/events.svg)

回答结束后，mod 会通过 `turn.complete` 钩子将最终回复作为 `answer` 事件发送。Web UI 根据事件的 `type` 决定修改页面的哪个部分。例如，`show` 会高亮依据行，`answer` 会在线程中显示回答。

```json
{
  "type": "answer",
  "id": "t91a9b8b4",
  "text": "是的，会在不查看 Retry-After 标头的情况下重试。…",
  "evidence": [
    { "label": "将 429 作为重试对象", "file": "src/http/retry.ts", "side": "new", "from": 10, "to": 10 }
  ]
}
```

## 3. 从 Claude Code 在 Web UI 中提问

当 Claude Code 有希望由用户选择的内容时，会通过名为 `AskUserQuestion` 的工具在终端中显示选项。在连接 Web UI 期间，这些选项会不显示在终端中，而显示为 Web UI 的卡片。下面的画面都是询问如何处理 Retry-After 的内容。左侧是在未连接 Web UI 时的终端，右侧是原型 Web UI。

![左侧是未连接 Web UI 的 Claude Code 在终端中显示的选项，右侧是在原型 Web UI 中显示相同问题的卡片](/img/blogs/2026/1210_ui-agent/web-5-ask.png)

mod 通过 `tool.call` 钩子接收 `AskUserQuestion`，并将问题发送到服务器。钩子会将用户在 Web UI 中选择的回答作为工具结果返回，因此不会显示终端对话框。

```ts
// plugin/hooks/register.ts（摘录）
on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
  for (let i = 0; i < 90; i += 1) {
    const r = await $.http.fetch(`${base}/bridge/ask`, { method: 'POST', headers: await headers($), body: JSON.stringify({ id, questions: e.questions }) })
    const got = JSON.parse(r.text || '{}')
    if (got.answers) return { result: { questions: e.questions, answers: got.answers } }
  }
  return next(e)   // 如果没有收到回答，则交给终端对话框处理
})
```

mod 的钩子每次最多只能运行 10 秒。不过，在等待通过 `$.http.fetch` 发送的 HTTP 请求响应期间，这段时间不计入这 10 秒（[Mods reference](https://code.claude.com/docs/en/plugins/mods/reference#limits)）。因此，钩子可以等待用户在 Web UI 中回答。

## 4. 即使 Claude Code 正在工作，也回复其他问题

Claude Code 在当前工作完成之前不会开始处理下一个请求。如果用户从终端请求的工作很耗时，那么 Web UI 中的问题会一直得不到任何回复。为此，对于工作期间收到的问题，我让系统先返回临时回答。下面画面中显示在问题下方的“目前正在执行等待 60 秒的命令。完成后……确认后再回答。”就是临时回答。

![对于在工作过程中提出的问题，显示了完成后会回答的临时回复](/img/blogs/2026/1210_ui-agent/web-7-interim.png)

撰写临时回答的是与正在工作的 AI 不同的另一个 AI。mod 通过 `$.model.fork` 将问题交给另一个 AI（[Use the mods API](https://code.claude.com/docs/en/plugins/mods/api#call-a-model)）。另一个 AI 会继承到目前为止的上下文。因此，如果是对话中已经读过的差异内容，它可以当场回答。不过，它无法使用读取文件等工具。对于尚未读取的差异内容，则如画面所示，仅返回当前正在执行什么工作。正式回答会在工作结束后由之前工作的 AI 给出。

![如果在长时间工作过程中通过 Web UI 提问，mod 会通过 $.model.fork 让另一个 AI 撰写临时回答并显示在 Web UI 中。工作结束后，mod 将请求放入当前对话，并在 Web UI 中显示正式回答](/img/blogs/2026/1210_ui-agent/busy.svg)

如果希望让另一个 AI 也能使用工具，可以不使用 `$.model.fork`，而改用 `$.agent.spawn` 启动子智能体。子智能体继承上下文后可以使用工具。它应该能够即使在工作期间也读取差异并给出正式回答，但原型中尚未尝试。

## 5. 从 Web UI 执行压缩或清除

在 Web UI 中多次提问后，上下文会逐渐膨胀。因此，我在 Web UI 的页头显示了上下文使用率，并放置了压缩和清除按钮。

![页头中有上下文使用率、压缩和清除按钮](/img/blogs/2026/1210_ui-agent/web-6-compact.png)

每当 AI 完成回答时，mod 都会从 Claude Code 读取使用率并发送到 Web UI。超过 85% 时，使用率会变为橙色，并显示“建议进行压缩”。

点击“压缩”后，mod 会等待 AI 回答结束，然后执行与 `/compact` 相同的摘要操作。点击“清除”后，mod 会输入 `/clear`。

执行 `/clear` 后，mod 注册的工具和与服务器的交互都会停止，AI 的上下文也会被清除。若要在清除后继续使用 Web UI，需要让 mod 重新连接等处理。原型中按如下方式重新连接。

```ts
// plugin/hooks/register.ts（摘录）
async function clear($) {
  await waitIdle($, 'clear')
  await $.command.run({ command: 'clear' })
  if (tokens) await keep($, tokens)   // 重新放置服务器令牌
  await setup($)        // 重新注册命令和工具
  await post($, { type: 'clear', state: 'done' })
  void poll($)          // 重新开始获取请求
}
```

使用 `claude --resume` 恢复对话时，也需要进行相同处理。原型还会将与服务器交互的令牌（第 9 节说明）存入 `$.store`，恢复后从中取回并重新连接。`$.store` 是 mod 可以存放值的位置之一，即使退出 Claude Code 后也会保留（[Use the mods API](https://code.claude.com/docs/en/plugins/mods/api#reach-files-processes-and-the-network)）。

## 6. 让输入按键（发送和换行）与 Claude Code 保持一致

可以从终端和 Web UI 两端向同一个对话写入内容。如果发送和换行的按键不同，就可能本想换行却发送了消息。因此，我让 Web UI 输入框的按键与 Claude Code 保持一致。下面的画面是未更改设置时的输入框。与 Claude Code 默认设置相同，Enter 发送，Shift+Enter 换行。

![输入框下方显示“Enter 发送，Shift+Enter 换行”](/img/blogs/2026/1210_ui-agent/web-8-keys.png)

Claude Code 的按键可以通过 `~/.claude/keybindings.json` 更改（[Customize keyboard shortcuts](https://code.claude.com/docs/en/keybindings)）。mod 会从该文件读取输入框按键设置（`Chat`）并发送到 Web UI。Web UI 据此决定发送和换行方式，同时也会更改输入框下方的提示。这个文件即使不重启 Claude Code 也会生效。因此，mod 会在 AI 每次回答完成后重新读取。

```ts
// plugin/hooks/register.ts（摘录）
async function postKeys($) {
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) || `${await $.env.get('HOME')}/.claude`
  const chat = {}
  try {
    const file = JSON.parse(String(await $.fs.read(`${dir}/keybindings.json`)))
    for (const block of file.bindings ?? []) if (block.context === 'Chat') Object.assign(chat, block.bindings)
  } catch { /* 如果文件不存在，Web UI 使用默认按键 */ }
  await post($, { type: 'keys', chat })
}
```

## 7. 将请求与提示词对应起来

Web UI 只发送请求名称和内容。对 AI 的指示（提示词）只写在插件的技能中。[技能](https://code.claude.com/docs/en/skills) 是记录 AI 操作步骤的 Markdown 文件。这是为了避免指示分散在 Web UI、服务器和技能中，导致修改回答方式时难以判断应该修改哪里。

下图上半部分是请求到达技能之前的流程。下半部分是第 2 节中介绍的事件流程。

![去程中，Web UI 操作会成为请求名称，mod 将其映射到技能。回程中，mod 将 AI 的动作变为事件，由 Web UI 渲染](/img/blogs/2026/1210_ui-agent/roles.svg)

点击“询问 AI”后，Web UI 会发送以下 JSON。`command` 是请求名称，`params` 是内容。

```json
{
  "command": "answer",
  "params": {
    "id": "t91a9b8b4",
    "pr": 7,
    "file": "src/http/retry.ts",
    "lines": "第 24～28 行",
    "code": "+  while (true) {\n…",
    "question": "遇到 429 时，会在不查看 Retry-After 的情况下重试吗？",
    "history": []
  }
}
```

服务器只接受名称已知的请求，内容则原样传递给 mod。调用技能的是 mod。由于服务器运行在 Claude Code 之外，无法调用技能。对于 `answer` 请求，mod 执行与用户输入 `/pr-review:answer` 相同的操作，并将 `params` 作为参数传递。

```ts
// plugin/hooks/register.ts（摘录）
void $.command.run({ command: 'pr-review:answer', args: JSON.stringify(params) })
```

参数会放入技能的 `$ARGUMENTS` 位置。AI 会按照其后的步骤作答。

```markdown
<!-- plugin/skills/answer/SKILL.md（摘录） -->
---
name: answer
disable-model-invocation: true
---
你将协助 PR 审查者。（中略）你的最终回复会原样作为回答显示在线程中。

## 请求

$ARGUMENTS

## 步骤

1. 首先，通过工具 `pr_plan` 用一句话在页面中显示要如何操作并回答
2. 如果尚未阅读此 PR 的差异，则通过工具 `pr_diff` 阅读
3. 通过工具 `pr_show` 将作为回答依据的行逐一高亮显示在页面中
4. 最后写出回答
```

压缩时需要保留什么内容，同样写在技能（`compact`）中，由 mod 将其作为压缩指示传递。

截至目前的设计，是基于组件职责和相互作用构建的。Web UI 作为展示层发送请求名称和内容，服务器作为中继层不查看内容而直接传递，mod 作为控制器根据请求名称分发给技能。作为逻辑的 AI 指示只由技能持有。

![上方展示职责和相互作用。Web UI 通过 JSON 发送请求名称和内容，服务器原样传递，mod 将请求名称分发给斜杠命令，而对 AI 的指示只由技能持有。下方展示原型中的实际对应物](/img/blogs/2026/1210_ui-agent/parts.svg)

基于职责和相互作用进行构建后，组件之间会形成松耦合，即使功能增加，需要修改的范围也不会扩散。若要改变回答方式，只需要修改技能。也更容易按组件进行测试，在原型中，E2E 测试代替 mod 来验证 Web UI 和服务器。即使请求增多并出现类似处理，也更容易集中在 mod 的分发部分。

## 8. 将问题与回答对应起来

如果从 Web UI 连续提出多个问题，这些请求会与终端中请求的工作一起排队等待。因此，mod 需要知道 AI 的回答对应哪个线程中的问题。

为此，Web UI 会在请求中加入线程 id。AI 开始回答请求时，mod 的 `turn.start` 钩子会收到该请求文本。mod 会从文本中查找 id，若找到，则将该回合的回答返回到对应线程。

![Web UI 的请求中包含线程 id。mod 将该请求放入当前对话，如果回合开始文本中存在 id，则将该回合视为该线程的内容；回合结束时，将回答返回到相同线程](/img/blogs/2026/1210_ui-agent/turns.svg)

```ts
// plugin/hooks/register.ts（摘录）
on('turn.start', async ($, e, next) => {
  const p = pending.find((x) => e.text.includes(x.id))
  if (p) await take($, p.id, e.turnId)   // 将此回合的回答返回到此线程
  return next(e)
})
on('turn.complete', async ($, e, next) => {
  if (turn && e.turnId === turn.turnId) await post($, { type: 'answer', id: turn.id, text: e.answer, evidence: turn.evidence })
  return next(e)
})
```

## 9. 防止滥用

从 Web UI 接收到的文本会原样成为当前对话的提示词。原型中，Claude Code 在 Docker Sandboxes 内以跳过权限确认的模式（bypassPermissions）运行。此模式下的 AI 会遵循提示词，无需确认即可使用工具。Docker Sandboxes 的默认模式会与主机共享工作目录。也就是说，任何能够向服务器发送文本的人，都可以让 AI 修改该目录中的文件。

因此，我将能够向服务器发送请求的一方限制为正确的 Web UI 和 mod。

![可能到达本地服务器的一方以及拦截机制。只有正确的 Web UI 和 mod 能够通过](/img/blogs/2026/1210_ui-agent/guard.svg)

检查 `Host` 标头是为了防止通过不同域名使请求到达同一服务器的攻击（DNS 重绑定）。

沙盒内的其他进程也能访问服务器。不过，如果没有令牌则会被拒绝。每次启动时生成令牌的方式与 Plannotator 相同。

## 10. 进行分发

将构建后的 Web UI 文件和服务器一并作为插件分发。这是因为插件没有在安装时执行构建的机制。服务器会连同所使用的库一起打包到一个文件中。使用者只需通过 `claude plugin install` 安装插件，并预先安装 Bun 即可。

mod 代码无法使用 Node.js API，也不能自行打开端口（[Use the mods API](https://code.claude.com/docs/en/plugins/mods/api#reach-files-processes-and-the-network)）。因此，服务器需要作为另一个进程运行。在原型中，mod 使用 Bun 启动放入插件中的服务器。

## 总结

mod 刚出现时，坦白说，我还在想它究竟能用来做什么。

这次让 AI 智能体制作使用 mod 的 Web UI 后，发现比预想中简单得多。在制作过程中，也能从 Web UI 与 AI 对话并让它修复，因此改进推进得非常快。由于是自己制作的 Web UI，不仅可以询问差异，还可以询问任意文件，也可以传达希望修复的内容。在原型中，也可以从询问整个 PR 的区域询问差异中不存在的文件。我感觉，mod 的优势在于能够在与该项工作的对话中，逐步培养适合自己工作方式的 Web UI。

Web UI 使用 [Solid](https://www.solidjs.com/) v2 制作。它具备构建界面所需的整套功能，让我觉得 Solid 很不错。仅使用 Solid 及其官方路由器，就能编写从服务器加载数据、等待加载期间与加载失败时的显示，以及页面状态的管理方式。不需要额外引入状态管理或数据获取库。Solid 使用类似 React 的 JSX 编写，是一种不使用虚拟 DOM、仅重新渲染变化部分的 UI 库。v2.0.0 刚于 2026 年 11 月 18 日发布（[solid-js@2.0.0](https://github.com/solidjs/solid/releases/tag/solid-js%402.0.0)）。目前相关信息还不多，等深入使用后，我也想写一篇关于 Solid 的文章。

试用的版本如下：

- [Claude Code](https://github.com/anthropics/claude-code) v2.1.328
- [Bun](https://bun.sh/) v1.4.4
- [Solid](https://www.solidjs.com/) v2.0.0
- [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/release-notes/) v0.54.0
- [Plannotator](https://github.com/backnotprop/plannotator) v0.28.61
