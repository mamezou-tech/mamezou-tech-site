---
title: I Tried Mods Because I Wanted to Talk to Claude Code Through a Custom Web UI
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

This is the Day 10 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

Hello, I am Ito from the Digital Architecture Business Division.

Recently, I used a tool called [AI-DLC](https://github.com/awslabs/aidlc-workflows) to add a feature for uploading Excel files and registering line items to an existing application whose internals I knew nothing about. It was completed from frontend to backend in about three hours, which was amazing!

We can leave the actual building to AI agents. As a result, however, people have more work to do verifying what AI agents create. One example is reviewing PRs produced by AI agents. If you add a comment to a line in a GitHub PR, it is clear what you are referring to, but the interaction becomes an exchange of review comments. With Claude Code in the terminal, you can ask questions conversationally, but you have to explain which file and which line you mean every time. I felt that neither option was easy to interact with.

Because I had trouble reviewing in the terminal, I also tried [hunk](https://github.com/modem-dev/hunk), a tool for reviewing changes made by AI agents. Hunk is a useful tool that lets you read diffs in the terminal and display AI-agent annotations alongside each line. However, it only handles changed diffs, which did not suit my use case of wanting to proceed while conversing with AI, so I stopped using it quickly.

That was when I had an idea. What if I could launch a Web UI tailored to my task from a terminal conversation and interact through that same conversation? I could select a line in the Web UI, ask a question, and, once satisfied, simply ask it to “fix it.”

![What was asked in the Web UI enters the terminal Claude Code conversation, and afterward, asking only “fix it” from the Web UI causes the AI to fix that line](/img/blogs/2026/1210_ui-agent/same-conversation.svg)

If this were possible, reviewing should become much easier. Looking around, I found that [Plannotator](https://github.com/backnotprop/plannotator), which lets you review AI-agent plans and code through a Web UI, connected the Web UI and terminal conversation. I used Plannotator as a reference for the connection part.

Claude Code, an AI agent, investigated and tried this based on information available as of November 19, 2026. Another AI agent looked for errors, and I also gave it a quick review. Please verify it in your own environment before adopting it.

## What needs to be possible?

What I wanted to build was a setup where the Web UI and terminal Claude Code view one shared conversation. I decided the Web UI needed to be able to do the following six things.

1. [Converse with Claude Code from the Web UI](#1-web-uiからclaude-codeと会話する)
2. [Operate the Web UI from Claude Code](#2-claude-codeからweb-uiを操作する)
3. [Ask questions in the Web UI from Claude Code](#3-claude-codeからweb-uiで質問する)
4. [Respond to other questions even while Claude Code is working](#4-claude-codeが作業中でも別の質問に返事をする)
5. [Compact or clear from the Web UI](#5-web-uiからコンパクトまたはクリアする)
6. [Match input keys with Claude Code (send and newline)](#6-claude-codeと入力キー（送信と改行）を合わせる)

The following four mechanisms are needed to support this.

7. [Associate requests with prompts](#7-依頼とプロンプトを対応付ける)
8. [Associate questions with answers](#8-質問と回答を対応付ける)
9. [Prevent unauthorized use](#9-不正利用を防ぐ)
10. [Distribute it](#10-配布する)

As a trial, I built a Web UI for reviewing PRs. When you type `/pr-review` in the terminal, a Web UI server starts and displays a URL. You open that URL in a browser to use it. When you select diff lines and ask a question, the AI in the terminal conversation answers while highlighting the supporting lines. The PR is an example from a fictional repository created by Claude Code, containing a short change that adds retries to an HTTP client. Below, I call each question-and-answer exchange for a line a thread.

![The PR review Web UI I built. Questions, answers, and supporting lines are displayed in threads for diff lines, and there is a panel on the right for asking about the entire PR](/img/blogs/2026/1210_ui-agent/web-ui.svg)

From here, let us look at how these ten items were implemented in this Web UI.

## 1. Converse with Claude Code from the Web UI

I investigated how to insert something asked in the Web UI (hereafter, a request) into the current terminal conversation. The only options that could do this were mods and channels.

Mods are a mechanism for changing Claude Code’s appearance and behavior using JavaScript or TypeScript code included in a plugin. Since Claude Code v2.1.287, you can use them without any configuration ([Mods overview](https://code.claude.com/docs/en/plugins/mods/overview)).

![A Web UI request enters the current conversation a person is using in the terminal with mods, whereas Agent SDK and claude -p enter a separate conversation started by the server](/img/blogs/2026/1210_ui-agent/choices.svg)

I did not use the other approaches for the following reasons.

| Method | Why I did not use it |
|---|---|
| <span style="white-space:nowrap">[channels](https://code.claude.com/docs/en/channels-reference)</span> | A mechanism for sending events from an MCP server to a running conversation. Because it is a research preview, custom channels require approval on every launch. Answers do not return to the Web UI unless the AI calls a reply tool. |
| <span style="white-space:nowrap">[Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview)</span> | A library for running the same agent as Claude Code from your own program. Since the server starts a separate conversation, Web UI requests do not enter the terminal conversation. |
| <span style="white-space:nowrap">[`claude -p`](https://code.claude.com/docs/en/headless)</span> | A command for running Claude Code non-interactively. Like Agent SDK, it creates a separate conversation, so Web UI requests do not enter the terminal conversation. |
| <span style="white-space:nowrap">[MCP Apps](https://modelcontextprotocol.io/extensions/apps/overview)</span> | An MCP extension in which an AI application renders a Web UI returned by an MCP server. Claude Code does not support it, so it cannot display a Web UI. |

A small local server runs between the Web UI and the mod. This server serves the Web UI and carries requests and answers. One exchange flows as follows.

![The flow of one exchange. A question from the Web UI enters the current conversation through the server and mod, and the lines cited by the AI and its answer return along the same path and appear in the Web UI](/img/blogs/2026/1210_ui-agent/flow.svg)

Mod code is a TypeScript or JavaScript file containing a function called `register`. Claude Code calls this function once when loading the mod. Inside it, the mod registers which functions it wants called at which times. For example, at these times:

- When a slash command is entered (`command.run`)
- When the AI calls a tool (`tool.call`)
- When the AI starts answering one request (start of a turn, `turn.start`)
- When the AI finishes answering (end of a turn, `turn.complete`)

The registered functions are called hooks. Hooks use Claude Code features through the `$` argument. `$` is the gateway for using Claude Code from a mod ([Use the mods API](https://code.claude.com/docs/en/plugins/mods/api)).

The prototype mod starts the server through a hook triggered when `/pr-review` is entered, then begins fetching requests.

```ts
// plugin/hooks/register.ts (excerpt)
export const register = (on) => {
  on('command.run', { command: 'pr-review' }, async ($, e) => {
    // (Start the server. Omitted.)
    void poll($)   // Start fetching requests
    return { text: `Screen URL (open it in your browser): ${url}` }
  })
}
```

The approach where the mod fetches requests from the server is the same as Plannotator. The server holds its response for up to 15 seconds until a request arrives (long polling), and the mod fetches the next request every time it receives a response. HTTP requests are sent using the mod feature `$.http.fetch`.

```ts
// plugin/hooks/register.ts (excerpt)
async function poll($) {
  while (/* Until a new loop begins with /clear or similar */) {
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

What was asked in the Web UI also remains directly in the terminal conversation.

The following screen shows the moment immediately after a request about lines 24 through 28 made in the Web UI entered the terminal conversation.

![A question asked in a Web UI thread has entered the terminal conversation as a request](/img/blogs/2026/1210_ui-agent/web-1-conversation.png)

## 2. Operate the Web UI from Claude Code

The AI highlights lines that it used as evidence in the Web UI and lists them as evidence in the thread. The following screen shows the Web UI with line 10 highlighted as evidence.

![The AI-cited line 10 is highlighted and listed in the thread as evidence](/img/blogs/2026/1210_ui-agent/web-2-operate.png)

A mod can add tools that the AI can call (`$.tool.register`). The AI calls those tools just as it calls Read or Bash, and the mod operates the Web UI from within them. In the prototype, I added `pr_show`, a tool that highlights evidence lines in the Web UI. The AI highlights each line it used as evidence one at a time using `pr_show`. Whenever a tool is called, the mod creates an event for the Web UI and sends it to the server through an HTTP POST. The server streams events to the Web UI using [SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events). SSE is a mechanism that lets a server continuously send data to a browser over one HTTP connection. Therefore, events can arrive many times even for a single question.

![For one question, events arrive at the Web UI every time the AI advances its process. The AI decides how many and what events to return according to the skill](/img/blogs/2026/1210_ui-agent/events.svg)

When it finishes answering, the mod uses the `turn.complete` hook to turn the final response into an `answer` event and sends it. The Web UI decides which part of the screen to change based on the event’s `type`. For example, `show` highlights evidence lines, while `answer` displays the answer in a thread.

```json
{
  "type": "answer",
  "id": "t91a9b8b4",
  "text": "Yes, it retries without checking the Retry-After header. …",
  "evidence": [
    { "label": "Includes 429 as a retry target", "file": "src/http/retry.ts", "side": "new", "from": 10, "to": 10 }
  ]
}
```

## 3. Ask questions in the Web UI from Claude Code

When Claude Code wants a person to choose something, it displays options in the terminal using a tool called `AskUserQuestion`. While connected to the Web UI, these options are displayed as cards in the Web UI instead of in the terminal. The following screen asks about how to handle Retry-After in both cases. The left side is the terminal when not connected to the Web UI, and the right side is the prototype Web UI.

![On the left are options displayed in a Claude Code terminal that is not connected to the Web UI; on the right is a card displaying the same question in the prototype Web UI](/img/blogs/2026/1210_ui-agent/web-5-ask.png)

The mod receives `AskUserQuestion` through a `tool.call` hook and sends the question to the server. The hook returns the answer selected by the person in the Web UI as the tool result, so no terminal dialog appears.

```ts
// plugin/hooks/register.ts (excerpt)
on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
  for (let i = 0; i < 90; i += 1) {
    const r = await $.http.fetch(`${base}/bridge/ask`, { method: 'POST', headers: await headers($), body: JSON.stringify({ id, questions: e.questions }) })
    const got = JSON.parse(r.text || '{}')
    if (got.answers) return { result: { questions: e.questions, answers: got.answers } }
  }
  return next(e)   // If no answer arrives, leave it to the terminal dialog
})
```

A mod hook can run for up to 10 seconds at a time. However, time spent waiting for a response to an HTTP request sent through `$.http.fetch` does not count toward those 10 seconds ([Mods reference](https://code.claude.com/docs/en/plugins/mods/reference#limits)). Therefore, the hook can wait until a person answers in the Web UI.

## 4. Respond to other questions even while Claude Code is working

Claude Code does not start the next request until its current task is finished. If a task requested by a person in the terminal takes a long time, questions from the Web UI would wait without receiving any response. Therefore, I made it return an interim answer first for questions that arrive while it is working. In the following screen, the text shown beneath the question—“It is currently running a command that waits for 60 seconds. Once it finishes… I will check and then answer.”—is an interim answer.

![An interim answer is displayed for a question asked during a task, stating that it will answer when the task is complete](/img/blogs/2026/1210_ui-agent/web-7-interim.png)

The interim answer is written by an AI separate from the AI doing the work. The mod passes the question to another AI with `$.model.fork` ([Use the mods API](https://code.claude.com/docs/en/plugins/mods/api#call-a-model)). The other AI inherits the context up to that point. Therefore, if the question is about a diff already read in the conversation, it can answer on the spot. However, it cannot use tools such as reading files. For a diff it has not yet read, it only returns what task is currently in progress, as shown on the screen. The full answer is provided by the AI that was doing the work once the task is complete.

![When a question is asked in the Web UI during a long task, the mod has another AI write an interim answer with $.model.fork and displays it in the Web UI. When the task finishes, the mod inserts the request into the current conversation and displays the full answer in the Web UI](/img/blogs/2026/1210_ui-agent/busy.svg)

If you want the separate AI to use tools as well, you can launch a subagent with `$.agent.spawn` instead of `$.model.fork`. A subagent can use tools while inheriting context. It should be able to read the diff and produce a full answer even while the main task is running, but I did not try this in the prototype.

## 5. Compact or clear from the Web UI

If you ask repeatedly through the Web UI, the context grows. Therefore, I displayed context usage in the Web UI header and added Compact and Clear buttons.

![The header contains context usage plus Compact and Clear buttons](/img/blogs/2026/1210_ui-agent/web-6-compact.png)

Every time the AI finishes answering, the mod reads usage from Claude Code and sends it to the Web UI. When usage exceeds 85%, the indicator turns orange and displays “Compacting is recommended.”

When “Compact” is pressed, the mod waits for the AI to finish answering and then has it summarize in the same way as `/compact`. When “Clear” is pressed, the mod runs `/clear`.

When you run `/clear`, tools registered by the mod and communication with the server stop, and the AI context is also erased. To keep using the Web UI after clearing, the mod needs to take measures such as reconnecting. In the prototype, I reconnected as follows.

```ts
// plugin/hooks/register.ts (excerpt)
async function clear($) {
  await waitIdle($, 'clear')
  await $.command.run({ command: 'clear' })
  if (tokens) await keep($, tokens)   // Restore the server tokens
  await setup($)        // Re-register commands and tools
  await post($, { type: 'clear', state: 'done' })
  void poll($)          // Resume fetching requests
}
```

The same measures are needed when resuming a conversation with `claude --resume`. The prototype also stores tokens used to communicate with the server (explained in section 9) in `$.store`, restores them from there when resumed, and reconnects. `$.store` is one of the places where mods can store values, and its contents remain even after Claude Code exits ([Use the mods API](https://code.claude.com/docs/en/plugins/mods/api#reach-files-processes-and-the-network)).

## 6. Match input keys with Claude Code (send and newline)

The same conversation can be written to from both the terminal and the Web UI. If the keys for sending and inserting a newline differ, you might send something when you intended to insert a newline. Therefore, I matched the Web UI input keys to Claude Code. The following screen shows the input field when settings have not been changed. Like Claude Code’s default behavior, Enter sends and Shift+Enter inserts a newline.

![Below the input field it says, “Enter to send, Shift+Enter for a newline”](/img/blogs/2026/1210_ui-agent/web-8-keys.png)

Claude Code keys can be changed in `~/.claude/keybindings.json` ([Customize keyboard shortcuts](https://code.claude.com/docs/en/keybindings)). The mod reads input-key settings for the input field (`Chat`) from this file and sends them to the Web UI. The Web UI uses them to determine sending and newlines, and also changes the guidance beneath the input field. This file takes effect without restarting Claude Code. Therefore, the mod rereads it every time the AI finishes answering.

```ts
// plugin/hooks/register.ts (excerpt)
async function postKeys($) {
  const dir = (await $.env.get('CLAUDE_CONFIG_DIR')) || `${await $.env.get('HOME')}/.claude`
  const chat = {}
  try {
    const file = JSON.parse(String(await $.fs.read(`${dir}/keybindings.json`)))
    for (const block of file.bindings ?? []) if (block.context === 'Chat') Object.assign(chat, block.bindings)
  } catch { /* If the file does not exist, the Web UI uses the default keys */ }
  await post($, { type: 'keys', chat })
}
```

## 7. Associate requests with prompts

The Web UI sends only the request name and contents. Instructions for the AI (prompts) are written only in plugin skills. A [skill](https://code.claude.com/docs/en/skills) is a Markdown file describing procedures for the AI. This is because if instructions are scattered across the Web UI, server, and skills, it becomes unclear what to modify when changing how answers are produced.

The top half of the following diagram shows the flow until a request reaches a skill. The bottom half shows the event flow seen in section 2.

![On the way out, a Web UI operation becomes a request name, and the mod associates it with a skill. On the way back, the mod turns AI actions into events, which the Web UI renders](/img/blogs/2026/1210_ui-agent/roles.svg)

When “Ask AI” is pressed, the Web UI sends the following JSON. `command` is the request name, and `params` contains its contents.

```json
{
  "command": "answer",
  "params": {
    "id": "t91a9b8b4",
    "pr": 7,
    "file": "src/http/retry.ts",
    "lines": "lines 24 through 28",
    "code": "+  while (true) {\n…",
    "question": "For 429, does it retry without checking Retry-After?",
    "history": []
  }
}
```

The server accepts only requests with known names and passes their contents directly to the mod. The mod calls the skill, because the server runs outside Claude Code and cannot invoke skills. For an `answer` request, the mod does the same thing as when a person enters `/pr-review:answer`, passing `params` as arguments.

```ts
// plugin/hooks/register.ts (excerpt)
void $.command.run({ command: 'pr-review:answer', args: JSON.stringify(params) })
```

The arguments are inserted where `$ARGUMENTS` appears in the skill. The AI then answers according to the subsequent steps.

```markdown
<!-- plugin/skills/answer/SKILL.md (excerpt) -->
---
name: answer
disable-model-invocation: true
---
You assist a PR reviewer. (Omitted.) Your final response will be displayed directly as the answer in the screen thread.

## Request

$ARGUMENTS

## Steps

1. First, use the `pr_plan` tool to display one sentence on the screen describing what you will do to answer
2. If you have not yet read this PR’s diff, read it using the `pr_diff` tool
3. Use the `pr_show` tool to highlight each line that supports your answer on the screen, one location at a time
4. Finally, write the answer
```

Likewise, what to retain during compaction is written in a skill (`compact`), and the mod passes it as the compacting instruction.

The design so far is built around component responsibilities and interactions. The Web UI, acting as the presentation layer, sends the request name and contents; the server, acting as a relay, transports them without inspecting the contents; and the mod, acting as the controller, routes request names to skills. Only skills hold the instructions to the AI, which are the logic.

![The top row shows responsibilities and interactions. The Web UI sends request names and contents as JSON, the server transports them as-is, the mod routes request names to slash commands, and only skills hold instructions for the AI. The bottom row shows the actual components in the prototype](/img/blogs/2026/1210_ui-agent/parts.svg)

Building around responsibilities and interactions keeps components loosely coupled, so the scope of changes does not expand as functionality grows. To change how answers are generated, you only need to modify the skill. It also makes testing each component easier; in the prototype, E2E tests stand in for the mod to verify the Web UI and server. Even if requests increase and similar processing appears, it becomes easier to consolidate it where the mod performs routing.

## 8. Associate questions with answers

When you ask several questions in sequence from the Web UI, those requests wait their turn together with tasks requested in the terminal. Therefore, the mod needs to know which thread’s question an AI answer belongs to.

To achieve this, the Web UI includes the thread ID in each request. When the AI starts answering a request, the request text is passed to the mod’s `turn.start` hook. The mod searches that text for an ID, and if it finds one, it returns that turn’s answer to the corresponding thread.

![A Web UI request includes a thread ID. The mod inserts the request into the current conversation; if the turn-start text contains an ID, it treats that turn as belonging to the thread; and when the turn ends, it returns the answer to the same thread](/img/blogs/2026/1210_ui-agent/turns.svg)

```ts
// plugin/hooks/register.ts (excerpt)
on('turn.start', async ($, e, next) => {
  const p = pending.find((x) => e.text.includes(x.id))
  if (p) await take($, p.id, e.turnId)   // Return this turn’s answer to this thread
  return next(e)
})
on('turn.complete', async ($, e, next) => {
  if (turn && e.turnId === turn.turnId) await post($, { type: 'answer', id: turn.id, text: e.answer, evidence: turn.evidence })
  return next(e)
})
```

## 9. Prevent unauthorized use

Text received from the Web UI becomes a prompt for the current conversation as-is. The prototype ran Claude Code inside Docker Sandboxes in a mode that skips permission confirmation (`bypassPermissions`). In this mode, the AI uses tools without confirmation according to the prompt. Docker Sandboxes’ standard mode shares the working directory with the host. This means that anyone who can send text to the server can make the AI modify files in that directory.

Therefore, I limited who can send requests to the server to only the legitimate Web UI and mod.

![Possible parties that can reach the local server and the mechanisms that block them. Only the legitimate Web UI and mod are allowed through](/img/blogs/2026/1210_ui-agent/guard.svg)

Checking the `Host` header prevents attacks that make another domain name reach the same server (DNS rebinding).

Other processes inside the sandbox can reach the server. However, they are rejected without a token. The approach of generating a token on each launch is the same as Plannotator.

## 10. Distribute it

I distribute the built Web UI files and server together as a plugin. This is because plugins do not have a mechanism for building during installation. The server and all the libraries it uses are bundled into a single file. Users only need to install the plugin with `claude plugin install` and have Bun installed.

Mod code cannot use Node.js APIs or open ports itself ([Use the mods API](https://code.claude.com/docs/en/plugins/mods/api#reach-files-processes-and-the-network)). Therefore, the server runs as a separate process. In the prototype, the mod starts the server included in the plugin using Bun.

## Conclusion

When mods first appeared, to be honest, I wondered what they would be useful for.

This time, when I had an AI agent create a Web UI using mods, it turned out to be surprisingly easy. Even while building it, I could converse with the AI through the Web UI and have it make fixes, so improvements progressed rapidly. Because it is a Web UI that I create myself, it can be made to ask about any file—not just diffs—and to communicate what I want fixed. Even in the prototype, the field for asking about the entire PR can ask about files that are not in the diff. I feel that the appeal of mods is being able to grow a Web UI tailored to your own work within the conversation for that work.

I built the Web UI with v2 of [Solid](https://www.solidjs.com/). It had all the features needed for building a UI, and I found Solid very appealing. With just Solid and its official router, I was able to write data loading from the server, displays for while loading and when loading fails, and how screen state is managed. There was no need to add separate state-management or data-fetching libraries. Solid is a UI library written in JSX similar to React that redraws only the parts that changed without using a virtual DOM. v2.0.0 was released only recently, on November 18, 2026 ([solid-js@2.0.0](https://github.com/solidjs/solid/releases/tag/solid-js%402.0.0)). There is still little information available, so I would like to write an article about Solid as well once I have used it more extensively.

The versions I tried were as follows:

- [Claude Code](https://github.com/anthropics/claude-code) v2.1.328
- [Bun](https://bun.sh/) v1.4.4
- [Solid](https://www.solidjs.com/) v2.0.0
- [Docker Sandboxes](https://docs.docker.com/ai/sandboxes/release-notes/) v0.54.0
- [Plannotator](https://github.com/backnotprop/plannotator) v0.28.61
