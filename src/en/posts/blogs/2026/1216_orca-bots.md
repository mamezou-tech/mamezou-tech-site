---
title: Managing Tasks Across Multiple Repositories with Orca Bots
author: soonki-chang
date: 2026-12-16T00:00:00.000Z
tags:
  - Orca
  - 生成AI
  - advent2026
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

This is the Day 16 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

While working on an implementation, a review request arrives for another repository. When handling multiple repositories, switching between them happens routinely. As I began assigning work to AI agents in parallel, the number of tasks progressing simultaneously also increased.

I use agents such as Codex in a development environment (ADE) called Orca. Previously, I would open the relevant Orca project and prepare a Git working directory (worktree) for each task. Now, I delegate that setup, including cleanup after the work is done, to Orca Bots.

![Overview of Orca operations. Bots that receive requests or events perform work, while humans review the results. It shows a design document repository, worktrees for implementation and review, and a chat with a secretary Bot.](/img/blogs/2026/1216_orca-bots/orca-operations.draw.svg)

## The Overhead of Moving Between Repositories

My team develops a single system across multiple Git repositories. Using a fictional inventory management system as an example, the UI code is stored in `inventory-ui`, while the API code that returns inventory data is stored in `inventory-api`. The basic design, including the roles and integration of the UI and API, is managed in a separate design document repository.

I also create an Orca project for each repository. The information agents reference is limited to what is necessary for the task. For an API modification, the references consist of the code in `inventory-api` and the design documents related to that change. The goal is to make necessary information easier to find and prevent UI-specific concerns from leaking into the API implementation.

![Create an Orca project for each repository. When developing the UI and API, refer to the relevant portions of the shared basic design in the design document repository.](/img/blogs/2026/1216_orca-bots/project-layout.draw.svg)

For example, while I am creating a warehouse selection field for the inventory list, a colleague submits a Pull Request (PR) for an API that supports warehouse specification and asks me to review it.

Leaving my UI work as it is, I open the Orca project for `inventory-api` and create a worktree for the review. I review it while discussing ideas with an agent, then clean up the worktree when finished and return to implementing the UI.

In actual work, additional review requests and non-development tasks interrupt as well. Each time, switching projects and creating or locating worktrees became burdensome.

## Delegating Work to Bots

I delegate worktree preparation and cleanup to Bots, and decide which Bot to ask for each type of work, such as design, implementation, and review. I can navigate to the next place I need to open through the Bot that received the request.

In Orca, a Bot accepts requests, and an agent (worker) responsible for the task operates in the target worktree. Even if review requests for both the UI and API overlap, I can open both tasks from under the same review Bot. [Orca official guide: task handoff procedure](https://orca.dev/docs/bots#step-in)

![An image of the Orca screen, with worktrees for API and UI reviews listed in the review Bot sidebar. On the right, the review results for an API PR are displayed.](/img/blogs/2026/1216_orca-bots/orca-screen.png)

*The screen image was created using fictional data. [Orca official demo screen for opening a worktree](https://orca.dev/docs/bots/open-in-orca.webp)*

## Division of Responsibilities Among Bots

Currently, I divide my regular work into four categories: design, implementation, review, and secretary. If the division is too granular, it becomes difficult to decide whom to ask. If too much is consolidated into a single Bot, the effort of explaining the scope of responsibility for every request increases. I divide work into units with clear boundaries and handoffs, such as Issues passed from design to implementation.

![The design Bot creates specifications and implementation Issues, while the implementation Bot takes over the Issues and creates Draft PRs. The review Bot investigates incoming review requests, and the secretary Bot checks schedules and compiles weekly reports and meeting minutes.](/img/blogs/2026/1216_orca-bots/bot-roles.draw.svg)

## Examples of Automation

For each Bot, you can configure automation that starts a session based on GitHub events or a scheduled time.

### PR Reviews

When a PR with a review request addressed to me is opened on GitHub, the review Bot creates a dedicated worktree and checks the changes and test results. I notice the request in Orca and open the session for the worktree used by the Bot as-is.

Because a workspace for the review has already been prepared, I can review in the same session by asking the agent about questions or verifying behavior on the spot. When the PR is closed, the Bot cleans up any worktrees with no remaining work.

![The flow from a GitHub review request, through the Bot preparing a dedicated worktree, my review in the same session, and cleanup after the PR is completed.](/img/blogs/2026/1216_orca-bots/pr-review.draw.svg)

### Weekly Report Drafts

Every evening, the secretary Bot checks the following day's schedule. If there is a regular status meeting, it gathers the progress of tickets and PRs related to me, along with that week's meeting minutes, and creates a draft weekly report. After I review the content, revise necessary sections, and approve it, the report is shared with team members and the project manager.

![Starting from a scheduled run, the flow checks for the next day's status meeting, drafts a weekly report based on Issues and PRs, and has me review it.](/img/blogs/2026/1216_orca-bots/weekly-report.draw.svg)

## Conclusion

Since Bots were released, the value I get from Orca has increased significantly. The more work I assign to AI agents in parallel, the greater the burden of understanding what is progressing where and when my review is needed.

By consolidating requests, progress, and workspaces in Orca, I have reduced the need to switch windows and made it easier to track the status of my work. I feel that reducing this kind of human cognitive load is also important for making agents useful in daily work.
