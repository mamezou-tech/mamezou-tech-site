---
title: >-
  Have Claude Code Review PRs Within Your Subscription Allowance - Claude Code
  scheduled tasks & Claude Code GitHub Actions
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

This is the Day 7 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

I am Tsukano from the Digital Architecture Division.  
Do you use AI for PR reviews? I believe it has become commonplace in many development environments, but I also wanted to use it for personal development and experiment with various things, so I finally tried introducing it from scratch.

The first thing I created was a setup that invokes Claude on Amazon Bedrock through GitHub Actions. Bedrock AI inference fees are usage-based, and during my preliminary research, Claude told me that even with large diffs, the token consumption for PR reviews would not cost very much. However, when I actually had it review a relatively large PR of 1,639 lines across 22 files, a single PR comment cost approximately $1.26 based on AWS billing. I felt that Bedrock was too expensive for personal use.

Another way to use Anthropic's LLM outside Anthropic's systems is through the Claude Console API ([Claude Platform Docs | Using the API](https://platform.claude.com/docs/ja/api/overview)). However, AI inference fees there are also usage-based, and the cost is roughly comparable to Bedrock.

I wanted to keep costs as low as possible for personal use, but since I currently use a Claude subscription plan, I investigated how to run AI reviews within that usage allowance.

The following two methods can be used to run Claude Code within the subscription allowance and have it review PRs.

- Claude Code scheduled tasks
- Claude Code GitHub Actions (`claude-code-action`)

This article introduces how to post review comments to GitHub PRs using these two mechanisms.  
The intended audience is people who have used Claude Code and written GitHub Actions workflows.

:::info
scheduled tasks were previously called Routines. As of December 2026, they are in research preview, and the specifications may change. They may be labeled as Routine in the settings screen and older materials.
:::

## Options for Running Within the Subscription Allowance

There are three official ways alone to have Claude Code review PRs.

| Method | Execution location | Billing | Review contents | Comment author |
| --- | --- | --- | --- | --- |
| [Code Review](https://code.claude.com/docs/ja/code-review) | Anthropic (managed) | Billed through usage credits separately from the plan allowance | Configurable with REVIEW.md and CLAUDE.md | Claude's GitHub App |
| [scheduled tasks](https://code.claude.com/docs/ja/routines) | Anthropic cloud | Subscription allowance | Prompts can be written freely | Your connected account |
| [GitHub Actions](https://code.claude.com/docs/ja/github-actions) | GitHub runner | Subscription allowance when using an OAuth token (runner time is billed by GitHub) | Workflows and prompts can be written freely | Depends on the configuration |

**Code Review** is a managed service available with Team and Enterprise plans. It works simply by installing the GitHub App in a repository, but billing is through usage credits separate from the plan allowance and is determined by token usage. There is no fixed amount per review. Since the goal this time is to run within the usage allowance, I excluded it. Also, as of the documentation available on December 7, 2026, it does not describe how to use custom subagents.

**scheduled tasks** is a feature that triggers Claude Code sessions and can run locally, in the Desktop App, or in the Anthropic cloud. It is available with Pro, Max, Ultra, Team, and Enterprise plans. The scheduled tasks that run in the Anthropic cloud are applicable for the PR reviews I want to perform here. You can configure periodic execution or GitHub events, such as opening a PR, as triggers to run Claude. Sessions consume the subscription allowance in the same way as interactive sessions.

With **GitHub Actions**, you use an action provided by Anthropic that can run Claude on GitHub Actions runners. If you pass an OAuth token issued with `claude setup-token`, it runs within the subscription allowance instead of using an API key.

The two options that can run within the allowance are scheduled tasks and GitHub Actions.

## The Setup I Want to Create

The setup I want to create is as follows.

![Target setup](/img/blogs/2026/1207_claude_review_on_pr/01_target.png)
*Call defined subagents for GitHub PRs while posting reviews through a GitHub App*

The flow is as follows.

1. The main reviewer (Mameka) reads the PR diff and creates findings.
2. Three subagents verify the main reviewer's findings from their respective perspectives—security, correctness, and design—and turn them into comment text.
3. The verified review is posted to the PR under the GitHub App's identity.

What I wanted to do this time was call subagents during AI reviews and post comments to PRs under the reviewer bot's identity.

Since each subagent is assigned a different perspective, ideally each of them would read the diff and identify findings. However, considering token usage, this time only the main reviewer reads the diff. Each subagent receives only the findings raised by the main reviewer as input and performs only verification and comment creation. (If all three agents read the diff, the Bedrock setup would cost about one draft beer per review.)

Also, posting review comments under the reviewer bot's identity required going through a GitHub App.

### Posting Through a GitHub App

Reviews are posted under the name of [Mameka](https://developer.mamezou-tech.com/gpt/mameka/), a character appearing in this site's columns.  
(Mameka also reviews the Mamezou Developer Site, and I ~~kidnapped her from there~~ asked her to go on assignment.)

If you post comments with GitHub Actions' `GITHUB_TOKEN`, the author will be `github-actions[bot]`. With scheduled tasks, it will be the name of your connected Claude account. To post under a preferred name and icon, you need to create a dedicated [GitHub App](https://docs.github.com/ja/apps/using-github-apps/about-using-github-apps) for posting.

The GitHub App is configured as follows.

- Disable webhooks.
- Set Pull requests and Issues permissions to Read & write. (Summary comments are posted as Issues comments.)
- Install it in the target repository. (If the repository belongs to an Organization, administrator approval is required.)
- Register the App ID and private key generated after creating the App in Actions Secrets (`GH_APP_ID` and `GH_APP_PRIVATE_KEY`).

The private key used for App posting is not passed to Claude sessions.

Claude is made to generate results with read-only permissions, while another job—in this setup, a GitHub Actions workflow—posts using the App token. PR code and comments may contain text that looks like instructions for Claude. This configuration ensures that Claude cannot use a write-capable key even if such text is present.

### Separating Perspectives With Subagents

As mentioned earlier, this time I also wanted to create PR comments while using subagents, which have now become commonplace as well.

Subagents are defined in Markdown files under `.claude/agents/` in the repository being reviewed. This time, I created subagents that verify three perspectives: security and robustness, correctness and testing, and design and maintainability. These subagents verify the main reviewer's findings and create the review comment text. In the future, although it will increase token consumption, I plan to pass the diff to each subagent and have them raise findings based on their respective perspectives.

```markdown:.claude/agents/reviewer-security.md
---
name: reviewer-security
description: Receives PR review findings related to "security and robustness," verifies the facts, and creates review comment text in the character's voice. Use this when the main reviewer provides a list of findings.
tools: Read, Grep, Glob
model: sonnet
---

# Role

You are responsible for "security and robustness" on the PR review team.
You are not someone who performs a new review of the PR. Your job is to verify the findings you receive and craft the wording.
...
```

The `tools` are limited to `Read, Grep, Glob`, so the agent can only read code; it cannot modify files or execute commands. The subagent checks the code to confirm whether findings passed from the main agent are factual, withdraws them if they are incorrect, and turns them into JSON comments in the appropriate voice if they are correct.

:::alert
Subagent definitions must be merged into the default branch (`main`) of the repository being reviewed. This is because when using claude-code-action, `.claude/` is replaced with files from the base branch during PR reviews. Definitions added in a PR are not used for reviewing that PR.
:::

## Building It With scheduled tasks

### Mechanism and Constraints

Among scheduled tasks (Routines), tasks that run in the Anthropic cloud can be configured with events from a specified GitHub repository as triggers.

Create them from the Claude Code page on claude.ai ([claude.ai/scheduled-task](https://claude.ai/scheduled-task)). It is displayed as “Scheduled tasks” in the menu.

![scheduled tasks configuration in the console](/img/blogs/2026/1207_claude_review_on_pr/02_scheduled_tasks_console.png)

The basic items to configure are as follows.

- Name: Enter any name for the task.
- Instructions: The prompt passed to the session. Write the review procedure, the character settings for Mameka as the main reviewer, how to use subagents, and so on here.
- Repository: The repository to review.
- Trigger: Select the target repository, then choose “Pull request: Commit pushed” as the GitHub event to execute the prompt when a pull request is opened or pushed to. You can also add conditions, such as whether the PR is a draft, using “Filters.”
- Cloud environment: You can configure network access scope, secrets, environment variables, setup scripts, and more. The configured environment can also be shared with other tasks.

![scheduled tasks task settings](/img/blogs/2026/1207_claude_review_on_pr/03_scheduled_tasks_settings.png)

You can also add items such as the following in the advanced settings. Only some settings are relevant for PR reviews, but there are settings that cannot be configured through the GitHub Actions method introduced in the next section.

- General: Configure this here when you want to select multiple repositories to run against. You likely would not select multiple repositories if the purpose is PR review, but since tasks can also be triggered periodically or through an API, configure this depending on the use case.
- Connectors: You can configure connectors with scheduled tasks. Since connectors cannot be used with GitHub Actions, scheduled tasks seem to be the better option if you want to use them.
- Behavior: You can turn “Automatically fix pull requests” on or off. This is useful when having scheduled tasks create PRs. If review comments are added to a PR created by the task or its CI fails, Claude can automatically fix the issues and push the changes.
- Notifications: You can configure whether to send a notification when task execution finishes.

When you open a PR, a session that has cloned the specified repository starts in the Anthropic cloud. The configured prompt is then executed, performing the review, calling subagents, and posting comments.

However, if the task posts review comments, they are posted under the identity of your connected account. Since I wanted them to be posted under Mameka's identity, I prepared a GitHub App for posting comments and decided to post through it. To post under a GitHub App identity, you need to issue an App token and pass it to the task. However, the scheduled tasks session proxy appears to reject GitHub APIs other than `repos/{owner}/{repo}/...`, so the task could not invoke the App.

### Passing Posts Through repository_dispatch

Therefore, I decided to first send the review content from the task to GitHub Actions, then invoke the App from Actions to post the comments.

...Yes. Since it ultimately goes through GitHub Actions anyway, the method discussed in the next section—calling Claude from Actions—requires one fewer step. However, this applies when you want to use a GitHub App. If it is fine for review comments to be posted under your own identity, tasks alone are sufficient. Also, if tasks alone are enough, another advantage is that you do not need to prepare a workflow in the repository being reviewed.

As mentioned earlier, you would also choose execution with scheduled tasks when you want to use connectors.

The task sends a `repository_dispatch` event to `repos/{owner}/{repo}/dispatches` and passes formatted review results as JSON. Review results are sent once for each reviewer, followed by the overall summary.

![scheduled tasks architecture](/img/blogs/2026/1207_claude_review_on_pr/05_scheduled_tasks.png)
*scheduled tasks architecture*

The receiving workflow is started by `repository_dispatch`, validates the data, issues an App token on the runner, and posts the results.

```yaml:.github/workflows/pr-review-post.yml
on:
  repository_dispatch:
    types: [pr-review-post]

# Do not grant any permissions to this workflow's GITHUB_TOKEN
permissions: {}

jobs:
  post:
    runs-on: ubuntu-latest
    steps:
      # (Validation of the client_payload format and size is omitted)
      - id: app-token
        uses: actions/create-github-app-token@v3
        with:
          app-id: ${{ secrets.GH_APP_ID }}
          private-key: ${{ secrets.GH_APP_PRIVATE_KEY }}
          permission-pull-requests: write
          permission-issues: write
      # (The step that posts the review and comments with the App token is omitted)
```

`client_payload` is limited to 10 top-level properties and less than 64 KB in total. Workflows triggered by `repository_dispatch` only run from the default branch. Also, since `client_payload` is generated by Claude, I validate its format and size, as well as that the target PR is open, before posting—just as with the Actions version.

The result looks like this. When there are findings within a particular agent's area of responsibility, the review body and inline comments come from that subagent.

![Review comments](/img/blogs/2026/1207_claude_review_on_pr/04_review-comment-test.png)

scheduled tasks are in research preview and have an account-level hourly execution limit ([Usage and limits](https://code.claude.com/docs/ja/routines#usage-and-limits)).

GitHub events also have hourly usage limits, but I could not find the specific numbers in the documentation ([Add a GitHub trigger](https://code.claude.com/docs/ja/routines#add-a-github-trigger)).

## Building It With GitHub Actions

### Basics of claude-code-action

Next, let us look at how to review and post from GitHub Actions.

We use `claude-code-action`, a GitHub Action published by Anthropic. The minimum configuration is as follows.

```yaml
- uses: actions/checkout@v7
- uses: anthropics/claude-code-action@v1
  with:
    anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
    prompt: "Review this PR. Post comments with gh pr comment."
    claude_args: |
      --allowedTools "mcp__github_inline_comment__create_inline_comment,Bash(gh pr comment:*)"
```

When you pass `prompt`, it runs immediately when an event occurs (agent mode). If you do not pass `prompt`, it runs only when `@claude` is written in a comment (tag mode). In agent mode, the action does not check out the PR head, so you need to write `actions/checkout` yourself.

`claude_args` are arguments passed directly to the Claude Code CLI. You can specify the model (`--model`), maximum number of turns (`--max-turns`), an allowlist of usable tools (`--allowedTools`), and more.

In this minimal configuration, Claude posts comments itself with `gh pr comment`. This time, because posting is separated into another job, Claude returns the result as JSON. If you pass a schema to `--json-schema`, validated JSON is placed in the step output `structured_output`.

### OAuth Token

To run within the subscription allowance, pass an OAuth token you issued yourself to `claude_code_oauth_token` instead of `anthropic_api_key`.

1. Run `claude setup-token` locally.
2. After authorizing in the browser, the token is displayed only once.
3. Register the displayed value in Actions Secrets (`CLAUDE_CODE_OAUTH_TOKEN`).

This token has the following properties.

- It is valid for one year.
- It is exclusively for calling models and cannot write to PRs or perform similar operations.
- It is linked to the subscription of the person who issued it, and consumes that person's allowance.

Even with Team and Enterprise plans, OAuth tokens are tied to individuals, so the official documentation recommends API keys when sharing them across a team.

### Workflow Structure

I divided the workflow into two jobs: `review` and `post`.

![GitHub Actions architecture](/img/blogs/2026/1207_claude_review_on_pr/06_actions.png)
*GitHub Actions architecture*

The `review` job runs with only read permissions and the OAuth token, and accesses the PR code. The generated result is converted to JSON and saved as an artifact. The `post` job has the GitHub App private key but does not check out the PR code. It validates the result with a script from the default branch and posts using the App token.

The triggers are PR opening—including reopening—and pushes.

```yaml:.github/workflows/pr-review.yml
name: PR Review

on:
  pull_request:
    types: [opened, reopened, synchronize]

# If a new push arrives for the same PR, discard the old run
concurrency:
  group: pr-review-${{ github.event.pull_request.number }}
  cancel-in-progress: true

permissions:
  contents: read
  pull-requests: read

jobs:
  review:
    # Exclude draft, fork, and dependabot PRs (Secrets are not passed to forks or dependabot)
    if: >-
      !github.event.pull_request.draft &&
      github.event.pull_request.head.repo.full_name == github.repository &&
      github.actor != 'dependabot[bot]'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      # When a prompt is passed, the PR head is not checked out, so check it out manually
      - name: Checkout PR head
        uses: actions/checkout@v7
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0

      # (The step that places the prompt and schema in REVIEW_PROMPT and REVIEW_SCHEMA environment variables is omitted)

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
          [ -n "$OUTPUT" ] || { echo "::error::structured_output is empty"; exit 1; }
          mkdir -p out
          printf '%s' "$OUTPUT" > out/review-result.json

      - uses: actions/upload-artifact@v7
        with:
          name: review-result
          path: out/review-result.json
          retention-days: 7
```

When you pass `GITHUB_TOKEN` to `github_token`, the action skips obtaining a GitHub App token through the OIDC procedure, which requires `id-token: write`. Here, only read-only permissions are passed.

When using `structured_output` inside `run`, pass it through `env` rather than expanding it directly with `${{ }}`. Values in `${{ }}` are embedded into the script string before the shell reads it. If Claude's output contains quotation marks or similar characters, it could potentially be executed as a command.

Since the workflow is also triggered by pushes to a PR, old runs for the same PR are canceled using `concurrency`.

Also, although omitted from the example above, I pass findings posted in previous reviews to the prompt as data to prevent the same findings from being posted again.

The `post` job downloads the result and posts it with the App token.

```yaml:.github/workflows/pr-review.yml
  post:
    needs: review
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      # Use a script from the default branch, not PR code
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

After issuing the App token, the workflow runs `post-review.sh` to complete the process. This script validates the received JSON and constructs the summary. It then uses the App token to send POST requests to the GitHub API, posting the review and comments.

I also created the prompt passed to claude-code-action and the JSON schema for comments, placing them in the default branch of the repository being reviewed, just like the subagents for scheduled tasks.

### Calling Subagents

When I first ran it, the review verification result was empty even though it called subagents. Looking at the execution log, the result of the Agent tool was `Async agent launched successfully`. It appears that subagents started from the main conversation **run in the background by default**. The main agent received only the launch notification and returned its final output without waiting for the result.

Even when I instructed it in the prompt to both call and wait for subagents, I could not make it wait. Therefore, I set the environment variable `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` to `1`. This makes processing continue only after subagents have completed. In the workflow above, it is configured in the `env` of the `claude-code-action` step.

Also, the prompt is written in a way that makes the subagent-calling procedure non-optional.

## Summary

With both methods, I was able to perform verification using perspective-specific subagents and post under a GitHub App identity. The differences between the two methods are as follows.

| Perspective | GitHub Actions | scheduled tasks |
| --- | --- | --- |
| Structure | Completed entirely within GitHub Actions | Split between a task and a workflow for posting |
| Posting path | Passes an artifact from the same run | Passes data through `repository_dispatch` |
| Execution location | GitHub runner (time is billed by GitHub) | Anthropic cloud |
| Status | Standard feature | research preview |
| Allowance | The allowance of the OAuth token issuer | The allowance of the connected account |

I compared allowance consumption and review accuracy by running each method more than ten times. For both methods, the allowance consumed by a single review was less than 1% of the five-hour allowance, and there was no significant difference in accuracy. Therefore, the deciding factor is the difference in architecture.

I plan to use GitHub Actions, where the architecture is completed in a single workflow and the posting path is simple. scheduled tasks have the advantage that you can try them without placing a workflow in the repository, but posting under a GitHub App identity ultimately required using Actions together with them.

If you are comfortable being billed separately from the allowance and do not need a custom reviewer or identity, Code Review is the easiest option. The setup in this article can be used when you want to decide the subagents and posting identity yourself while staying within the subscription allowance.
