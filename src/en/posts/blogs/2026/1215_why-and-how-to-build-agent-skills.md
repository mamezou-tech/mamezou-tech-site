---
title: >-
  A Recommendation for Generative AI “Skills” — Trying Various Ways to Create
  Them with Claude Code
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

This is the Day 15 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

Please, BK Japan, bring BigBet back.

:::info

BK Japan: The Japanese subsidiary of the hamburger chain Burger King (operated by BK Japan Holdings).

BigBet: A burger launched by Burger King on March 17, 2023, as “a major gamble staking the company's fate.” It was an outstanding burger featuring two flame-grilled 100% beef patties, two slices of cheddar cheese, and a special Aurora sauce newly developed specifically for this product (rumor has it that it was originally released to compete with McDonald's Big Mac). Around 2025, it disappeared from the official website's menu before anyone noticed (why...?).

:::

Hello, this is Ishihara. Recently, opportunities to use generative AI in the workplace have increased dramatically. Of course, there is personal use, but in team development, I think there are many situations where you want AI agents to automatically perform routine tasks or easily share domain knowledge from within a project with AI.

“Skills (Agent Skills)” are useful in such situations. Originally a mechanism created by Anthropic for Claude, they have now become an open standard. They can be used with many generative AI tools, including GitHub Copilot, OpenAI Codex, and Cursor. In this article, I will first introduce what skills are and what they can be used for, then try several patterns for creating skills using Claude Code as an example.

This article is intended for the following readers:

- People who have started using generative AI tools such as Claude Code, Copilot, or Codex, but have not yet tried skills
- People who are tired of writing the same prompts over and over
- People who want to create skills but feel that writing SKILL.md from scratch is a hassle

(This article is based on information available as of December 2026. Updates in the generative AI space happen quickly, so please also check the official documentation for the latest information.)

## What Are Generative AI “Skills”?

Skills are a mechanism for teaching generative AI agents “how to perform specific tasks” or “specialized knowledge.” Their contents are very simple: a folder containing a Markdown file named `SKILL.md` becomes one skill.

Put simply, it is like being able to save the procedure manuals and materials that you used to paste into chat every time as files.

### Originally a Claude Feature, Now an Open Standard

Skills began when Anthropic announced them as a feature for Claude (Agent Skills) in October 2025. They were subsequently released as an open standard specification in December 2025 ([agentskills.io](https://agentskills.io)). Then, in October 2026, they were donated to the Agentic AI Foundation (AAIF), which is under the Linux Foundation just like MCP.

According to Anthropic's announcement, as of October 2026, more than 70 agent products, including ChatGPT, Cursor, and GitHub Copilot, support skills. A major characteristic of skills today is that a skill created once can be reused across multiple tools (reducing the effort of having to rewrite configuration files for every tool).

### How Skills Work (Progressive Loading)

The key point about skills is that their contents are not loaded until needed. This is called “Progressive disclosure” in the specification, and content is loaded in the following three stages:

1. At startup: Only the name and description of all skills are loaded (approximately 100 tokens per skill)
2. When a task matches the description: The main body of SKILL.md is loaded
3. When needed: Supporting files such as scripts and reference materials are loaded or executed

Therefore, even if you install many skills, they cost almost nothing while unused (this is different from writing everything in a configuration file that is always loaded).

### How to Write SKILL.md (Common Specification)

The only required items in the common specification are `name` and `description` in the front matter.

:::info

Front matter refers to information about the file itself (metadata), written at the beginning of a Markdown file between `---` and `---`. Its contents are written in YAML format as `key: value`. Since it is separate from the main body, tools can extract the name and description from it without reading the body. In addition to skills, it is often used to write blog article titles, dates, and tags.

:::

```markdown
---
name: (skill name)
description: (what the skill does and when to use it)
---

## Procedure
(Write procedures and notes freely)
```

- `name`: Lowercase alphanumeric characters and hyphens only, up to 64 characters. It must match the folder name.
- `description`: Up to 1,024 characters. Write both “what it does” and “when to use it.”

The folder structure is as follows. Other than SKILL.md, all files are optional.

```text
my-skill/
├── SKILL.md      # Required: metadata + instructions
├── scripts/      # Optional: scripts to execute
├── references/   # Optional: reference materials
└── assets/       # Optional: templates, etc.
```

There are no strict rules for writing the body, but it is recommended to keep SKILL.md within 500 lines and separate detailed materials into `references/` and similar directories.

### Where to Put Skills in Major Tools

While the format is shared, where you place skills differs slightly by tool (as of December 2026).

| Tool | Project | Personal |
| --- | --- | --- |
| Claude Code | `.claude/skills/` | `~/.claude/skills/` |
| GitHub Copilot | `.github/skills/`, `.claude/skills/`, `.agents/skills/` | `~/.copilot/skills/`, `~/.agents/skills/` |
| OpenAI Codex | `.agents/skills/` | `~/.agents/skills/` |

GitHub Copilot also reads `.claude/skills/`, so skills created for Claude Code can be used in Copilot as-is.

## Skills in Claude Code

From here, we will look at skills in Claude Code as an example of generative AI. In Claude Code, if you write procedures and instructions in a Markdown file called `SKILL.md` and place it in the designated location, Claude will automatically load it when it determines it is necessary. You can also invoke it yourself with `/skill-name`.

### Differences from CLAUDE.md and Slash Commands

- CLAUDE.md: Always loaded every time. This is where you write project assumptions and “facts.”
- Skills: Loaded only when necessary. This is where you write “procedures” and “methods.”
- Custom slash commands (`.claude/commands/*.md`): These are now integrated into skills. Existing command files will continue to work, but if you want to include supporting files, it is recommended to migrate them to skills.

The official documentation also describes “when you keep pasting the same instructions into chat” and “when part of CLAUDE.md has become procedures rather than facts” as good times to turn something into a skill.

### Contents of SKILL.md

In Claude Code, in addition to the common `name` and `description` fields, you can use Claude Code-specific fields as well. A minimal configuration looks like this:

```markdown
---
name: meeting-minutes
description: Format rough meeting notes into the team's meeting-minutes format
disable-model-invocation: true
---

Format the pasted meeting notes into minutes using the following procedure.
* Do not fill in content not written in the notes through guesswork; write "Needs confirmation" for unclear points.

## Procedure
1. Extract "Decisions," "To-dos (assignee and due date)," and "Tasks before the next meeting" from the notes
2. Limit detailed exchanges to only the key points
3. Summarize using the following format

## Meeting Minutes Format
### Meeting Name, Date/Time, and Participants
### Decisions
### To-dos (Assignee / Due Date)
### Tasks Before the Next Meeting
```

Commonly used front matter fields are as follows:

- `name`: The name used when invoking with `/` (optional in Claude Code; defaults to the directory name when omitted)
- `description`: What kind of skill it is and when to use it. Claude uses this to decide whether to use the skill (the most important field)
- `disable-model-invocation: true`: Prevents Claude from invoking the skill automatically, making it run only via `/name` (intended for tasks with side effects, such as deployments). When omitted, the default is false; in addition to invoking it with `/name`, Claude can invoke it automatically when it judges that the request matches.
- `when_to_use`: Supplemental information about what kinds of requests the skill should be used for
- `user-invocable: false`: Hides the skill from the `/` menu and makes it a skill only Claude can use automatically (for background knowledge such as business knowledge or regulations that users have no reason to invoke directly). The default when omitted is true.
- `allowed-tools`: Tools that can be used without confirmation while the skill is running

### Placement Locations

| Location | Path | Scope |
| --- | --- | --- |
| Personal | `~/.claude/skills/<skill-name>/SKILL.md` | All projects on your PC |
| Project | `.claude/skills/<skill-name>/SKILL.md` | That repository (shared with the team if committed) |
| Plugin | `<plugin>/skills/<skill-name>/SKILL.md` | Environments where the plugin is enabled |

It seems best to place reusable team items in the project and commit them, while placing personal-only items in your personal folder.

## What Can Skills Be Used For?

Tasks where you “explain the same thing to generative AI every time” or “provide the same materials every time” can generally be turned into skills. It is easy to organize their uses by broadly dividing them into two types: “procedure-based” and “knowledge-based.”

*“Procedure-based” and “knowledge-based” are not official terms; they are terms used in this article. The Claude Code official documentation refers to them as “Task content” and “Reference content,” respectively.

### Type 1: Procedure-Based (Task) Skills

This type teaches the AI, “Perform this task using this procedure.” Use it when you want work with an established flow to be performed at the same quality every time.

Examples of use cases include:

- Have it write commit messages and pull request descriptions according to team rules
- Perform pull request self-reviews using a checklist with established perspectives
- Summarize weekly reports and work reports in a fixed format
- Create test data or execute environment setup procedures in the same way every time
- Execute tasks with side effects, such as deployments, only when `/deploy` is entered

Procedure-based skills are often invoked manually. For example, a skill that writes commit messages and pull request descriptions according to team rules might look like this. Since it only needs to run when you type `/commit-message`, add `disable-model-invocation: true` in Claude Code. This prevents the AI from executing it on its own.

```markdown
---
name: commit-message
description: Create a commit message and pull request description from staged changes according to team rules
disable-model-invocation: true
---

Create a commit message and pull request description according to the following rules.
* Do not commit or push; only propose the text.

## Procedure
1. Check the changes with `git diff --staged`
2. Create a commit message and pull request description from the changes

## Commit Message Rules
- The first line must be in the format "type: summary" and within 50 characters (type must be one of feat / fix / refactor / docs / test)
- Leave the second line blank, and write the reason for the changes from the third line onward
- Write in Japanese

## Pull Request Description Format
### Summary
### Changes
### Verification
### Review Points
```

### Type 2: Knowledge-Based (Reference) Skills

This type teaches the AI, “Know this when working in this area.” Rather than procedures, it provides conventions and domain knowledge to apply to work.

Examples of use cases include:

- Internal coding standards, naming conventions, and design patterns
- Business terminology glossaries
- Lists of table definitions and code values
- How a system works and external API specifications

In SI projects, there are likely many situations where this type is useful. The image is that you give the AI the same materials provided when a new team member joins a project.

Rather than being invoked manually, knowledge-based skills are generally loaded automatically by the AI when performing related work. In Claude Code, adding `user-invocable: false` makes the skill available only to Claude without showing it in the `/` menu.

```markdown
---
name: order-domain
description: Business terminology and table definitions for an order management system. Use when reading or writing code related to orders, shipments, and billing.
user-invocable: false
---

## Terminology
- Order: The state in which a customer's order has been confirmed (different from reception; reception is the provisional registration state)
- Shipment: ...

## Detailed Materials
- For table definitions, see [references/tables.md](references/tables.md)
- For the list of code values, see [references/codes.md](references/codes.md)
```

Key points when creating knowledge-based skills are as follows:

- If there are many materials, write only an overview and table of contents in SKILL.md, and separate the details into `references/` (because only the necessary files are read, this saves context)
- Write specifically in the description what kinds of tasks it should be used for. A knowledge-based skill is meaningless if it is not invoked, so this is even more important than for procedure-based skills.
- For frequently changing data (such as database contents), retrieve it as needed through MCP or similar tools rather than copying it into a skill. Put knowledge that does not change much into skills, such as conventions, rules, terminology, and mechanisms.

### Guidelines for Choosing Between Them

|  | Procedure-Based (Task) | Knowledge-Based (Reference) |
| --- | --- | --- |
| What it teaches | How to perform a task | Knowledge to apply to work |
| Main invocation method | Invoke manually (`/skill-name`) | Automatically loaded by the AI |
| Examples | Commits, reviews, weekly reports | Conventions, business terminology, system specifications |
| Claude Code configuration example | `disable-model-invocation: true` | `user-invocable: false` |

Of course, you can include both procedures and knowledge in one skill as well (for example, “Review using this procedure according to these conventions”).

You can also place scripts and reference materials created when making a skill in the same folder as SKILL.md. Being able to provide a “procedure manual + toolbox” together is another convenient feature.

From here, I will introduce how to create skills using Claude Code as an example. Note that similar approaches are possible in other tools as well; for example, OpenAI Codex includes a built-in “skill for creating skills” called `$skill-creator`.

## Method 1: Write SKILL.md Manually

First, the basic method. Just create a directory and place SKILL.md in it.

```bash
mkdir -p ~/.claude/skills/<skill-name>
```

Save SKILL.md in the folder you created (see “Contents of SKILL.md” above for its contents). Then launch Claude Code and verify that it works in one of the following ways:

1. Discuss something related to it (check whether Claude uses the skill automatically; skills with `disable-model-invocation: true` are not invoked automatically)
2. Run `/<skill-name>` (direct invocation)

The advantage of writing it manually is that you can make the contents completely original. On the other hand, you need to think through how to write the description and structure it yourself, so I do not particularly recommend this as a creation method.

## Method 2: Use the Skill for Creating Skills (skill-creator)

For those who think, “Writing skills manually is a hassle...,” I recommend Anthropic's official “skill-creator.” As the name suggests, it is a skill for creating skills.

### Installation

Launch Claude Code and run the following:

```text
/plugin install skill-creator@claude-plugins-official
```

* If you see `Marketplace "claude-plugins-official" not found`, the marketplace has not been registered. First run `/plugin marketplace add anthropics/claude-plugins-official`, then install it again.

### Trying It Out

Once it is installed, just ask normally.

```text
Use skill-creator to create a skill that tells me today's weather forecast. I want to know: 1. What time it will start and stop raining, 2. Whether the temperature will be warm or cold, and 3. Any other notable information (such as whether weather warnings or advisories have been issued).
```

The skill-creator will then proceed in a flow like the following:

1. Ask about the task you want it to perform, when you want to use it, the output format, and so on
2. Create a draft of SKILL.md
3. Prepare test prompts and compare using the skill with not using it
4. Improve SKILL.md and the description while reviewing the results

![Screenshot: Creating a skill with skill-creator 1](https://i.gyazo.com/99f25e3d27d1e69330cf58c37a8bee6e.png)
![Screenshot: Creating a skill with skill-creator 2](https://i.gyazo.com/f4f5b00bae4a8ddf4f07bb80a96e1f56.png)

Personally, what I appreciate is that it does not simply create the skill and stop; it also “evaluates” it. It can execute each test case with subagents to judge pass/fail, check whether the description responds as intended (for example, whether it is accidentally triggered by requests that should not trigger it), and suggest revisions. It can also evaluate existing skills if you ask it, “Evaluate this skill.”

(Running all evaluations uses a fair amount of time and tokens, so for a small skill, simply creating it is probably sufficient.)

## Method 3: Turn Session Interactions into a Skill

Personally, I think this is the most practical method.

The procedure is simple: first, work normally with Claude Code. Along the way, make corrections such as “Not like that, do it this way,” or give directions such as “Do it in this order,” and complete the task properly from start to finish once. Then, at the end, ask this:

```text
Turn our current interaction into a skill.
```

If skill-creator is installed, it will extract the tools used, the work order, points you corrected along the way, input/output formats, and so on from the conversation history, then ask questions only about missing parts. Rather than explaining from scratch “what kind of skill you want,” you can turn the work you actually performed directly into a reusable form, which reduces rework.

I think the following are useful tips:

- Corrections given during the process are especially important, so do not hesitate to fix things before turning them into a skill (for example, “Always write in Japanese” or “Run tests at the end”)
- Do not mix multiple tasks into one session (perform only the task you want to turn into a skill)
- Always review the completed SKILL.md contents (occasionally, it may include information that was only relevant at that time)

## Method 4: Teach It by Showing Screen Operations

If you want to turn browser or application operation procedures into a skill, you can also teach it by showing the screen.

### “Record a skill” in the Claude Desktop App

Claude's desktop app has a feature called “Record a skill” (“Skillsを記録” in the Japanese UI). By working while recording your screen and explaining aloud, Claude automatically creates a skill from the content. It is particularly recommended for turning repetitive daily clerical work into skills.

This time, I tried it using the Windows version of the desktop app.

1. Click “Skillsを記録” from the “+” button at the bottom-left of the desktop app's input field

![Screenshot: “Skillsを記録” in the “+” menu](https://i.gyazo.com/2b30a946d39f4a50950e6d065fb20a61.png)

2. Click “Start recording” in the dialog

![Screenshot: Recording start dialog](https://i.gyazo.com/5c647f7366124e17607bb571611f5875.png)

3. While operating the screen, explain aloud what you are doing and why
4. When you stop recording, the skill is created

![Screenshot: Skill creation complete](https://i.gyazo.com/b772db11e18304c792cfce5b3967d7c2.png)

5. Click the “Save” button once to review the contents of the created skill. If there are things you want to change, point them out directly in the session.
6. Click the “Save” button again to save the skill.

Everything displayed on screen during recording is recorded, so be careful not to show secret information such as passwords (it would be scary to accidentally show an administration screen for a production environment). Voice explanations can convey things that cannot be understood from the screen alone, such as “why this step is skipped” and “what criteria are used for selection,” so a better skill results if you speak up without feeling self-conscious.

* As of December 2026, the official help says that it is available for Cowork on Mac and Pro / Max / Team plans, but I was able to use it in the Windows desktop app on my machine as well. It may not appear depending on your environment or plan.

## Method 5: Grow Skills from CLAUDE.md or Slash Commands

Finally, this is a method for creating skills from things that already exist. Rather than writing something new, this may actually be the easiest approach.

### Extract “Procedures” from CLAUDE.md into Skills

As you grow CLAUDE.md, descriptions such as “When doing XX, follow this procedure” tend to increase without you noticing. Since CLAUDE.md is loaded every time, moving such procedures to skills saves context. Running `/doctor` may also suggest moving CLAUDE.md content into skills.

### Migrate Slash Commands to Skills

Existing command files such as `.claude/commands/deploy.md` can be used as skills simply by moving them to `.claude/skills/deploy/SKILL.md`. The invocation method (`/deploy`) does not change. An advantage is that you can place supporting files such as scripts alongside them.

### Refer to Publicly Available Skills

It is also recommended to refer to skills published by Anthropic (such as those in GitHub's anthropics/skills) or skills in plugin marketplaces, and customize them for your own use. However, skills created by others may execute scripts, so inspect their contents before using them.

## Tips for Growing Skills

After creating various skills, I have summarized the points I think are worth keeping in mind.

1. First consider whether a skill is needed in the first place: One-off tasks or tasks whose procedures change every time will not get much use even if turned into skills. For things that can be handled by a single prompt, things where one line in CLAUDE.md is sufficient as an assumption that must always be followed, or things that can be mechanically processed by scripts or hooks, those alternatives are enough.
1. The description is everything: Claude decides whether to use a skill by looking at its description. Write both “what it does” and “when to use it” in language users would actually say. Claude Code's skill list includes only the first 1,536 characters of the combined description and `when_to_use`. When there are many skills, the descriptions themselves may be omitted, so write important information at the beginning. Note that the common specification's description limit is 1,024 characters, so follow that limit if you want to use the skill with other tools as well.
1. One task per skill: It is easier to combine multiple small skills than one huge skill that can do everything.
1. Keep SKILL.md short: The official recommendation is no more than 500 lines. Put detailed materials into separate files (such as `reference.md`) and link to them from SKILL.md so they are read only when necessary.
1. Use manual invocation for tasks with side effects: For things that would be problematic if executed automatically, such as deployments and data deletion, use `disable-model-invocation: true`.
1. Put rules that must absolutely be followed into hooks: Skills are ultimately requests to Claude, so it may occasionally fail to follow them. For checks that must be executed every time, implementing them through hooks is more reliable.
1. Review periodically: If you create too many skills, the list alone consumes context. You can check unused skills with `/skill-doctor`.
1. Use a smart model for creation and the actual model for testing: Reasoning ability helps with organizing procedures and differentiating descriptions. Therefore, using a smart model such as Opus for skill creation seems to result in less rework. On the other hand, official best practices recommend “testing with every model you plan to use, since skill effectiveness depends on the model.” A skill may work well with Opus but lack sufficient explanation for Haiku, so test it at least once with the models you regularly use as well.

If a skill is not being invoked properly, ask, “Show me the list of available skills,” and check whether it appears in the list. You can verify whether the front matter is written correctly with `claude plugin validate ~/.claude/skills`.

## Conclusion

This time, I introduced the basic mechanism of generative AI “skills” and various ways to create them using Claude Code as an example.

One thing I repeatedly felt while writing this article is that the official Japanese documentation for Claude Code is incredibly comprehensive, easy to read, and truly appreciated. I would like to take this opportunity to express my gratitude.

I have written a lot about skills, but even without them, current models can return answers that are roughly 80 out of 100 for general matters. I think it is important to create and use skills while considering whether “this skill is really necessary” (and regular maintenance is necessary as well).

## References

- [Extend Claude with Skills (Claude Code Official Documentation)](https://code.claude.com/docs/ja/skills)
- [skill-creator (anthropics/claude-plugins-official)](https://github.com/anthropics/claude-plugins-official/tree/main/plugins/skill-creator)
- [Record skills with Claude Cowork (Claude changelog)](https://claude.com/ja/changelog/record-a-skill)
- [How to create custom skills (Claude Help Center)](https://support.claude.com/ja/articles/12512198-how-to-create-custom-skills)
- [Best practices for creating skills (Claude Official Documentation)](https://platform.claude.com/docs/ja/agents-and-tools/agent-skills/best-practices)
- [Agent Skills (agentskills.io)](https://agentskills.io)
- [Agent Skills Specification](https://agentskills.io/specification)
- [Donating Agent Skills to the Agentic AI Foundation (Anthropic)](https://www.anthropic.com/news/donating-agent-skills-to-the-agentic-ai-foundation)
- [Agent Skills (GitHub Docs)](https://docs.github.com/ja/copilot/concepts/agents/about-agent-skills)
- [Build skills (ChatGPT / Codex)](https://learn.chatgpt.com/docs/build-skills)
