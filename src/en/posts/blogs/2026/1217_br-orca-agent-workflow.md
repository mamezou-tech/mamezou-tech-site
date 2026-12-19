---
title: Trying Agent Task Management with Beads Rust
author: masayuki-kono
date: 2026-12-17T00:00:00.000Z
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags:
  - beads
  - Claude Code
  - Codex
  - Orca
  - 生成AI
  - AIエージェント
  - advent2026
translate: true

---

This is the 17th article in the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

When assigning work to coding agents, you may need to explain the background again when opening a new session. A new session starts without the conversation from the previous session, so it does not know what was discovered during research, specifications agreed upon with people, or issues raised in reviews. If details are omitted from the explanation, the quality of the work declines. Some information can be carried over using memory features ([Claude Code](https://code.claude.com/docs/ja/memory), [Codex](https://developers.openai.com/codex/memories)), but I intentionally do not use them. Since agents decide what to record, feedback from one situation may be brought into another task and conflict with conventions or skills. Until now, I handled this by leaving handoffs in Markdown and having the next session read them. However, as the number of tasks increases, the burden of tracing the history from Markdown handoffs becomes high.

To address this burden, since around October 2026, I have been trying a task ledger called BR ([Beads Rust](https://github.com/Dicklesworthstone/beads_rust)). In BR, the assignee, status, and relationships for each task remain in the ledger, allowing history to be traced by ID. Even without explaining the history again to a new session, the agent can begin by reading the records of the tasks it needs. This article introduces the following two topics:

- What I learned and liked after trying BR
- How combining BR with [Orca](https://orca.dev) made it easier for agents to work

The examples in this article are fictional examples created for explanation, based on the subject matter of the projects introduced in the following articles.

@[og](https://developer.mamezou-tech.com/robotics/solar-panel-clean-robot/dji-drone-psdk-introduction/)

@[og](https://developer.mamezou-tech.com/robotics/solar-panel-clean-robot/dji-drone-psdk-custom-widget/)

There is already plenty of information on the web about how to prepare conventions and skills for agents, so this article does not cover that topic.

## In Human Development, One Issue Had One Assignee

When people were implementing the work, one Issue generally had one assignee. The assignee investigated, implemented, and submitted a PR. Independent reviews were generally performed by other people within the PR.

Structuring the work before the Issue was also done by people. Requirements were structured and divided into units small enough to complete within a short period. People still do this part today, even when agents handle the work afterward.

## After Assigning Work to Agents, One Issue Became n Tasks

Since I began assigning work to agents, the approach has changed. Now, a single Issue is divided into tasks whose completion criteria can be verified individually, and many of those tasks are handled by separate agents. As an example, consider an Issue for controlling a custom payload device through operations from a drone remote controller. The IDs and task descriptions are fictional examples for explanation, divided by process to make them easier to explain.

```mermaid
flowchart LR
  T1("Alignment<br>(for Round 1)<br>Input: Issue<br>Control the payload device<br>through operations from<br>the remote controller")
  subgraph S1["Round 1: Coordinator 1 rb-a1b"]
    A1["rb-a1b.1<br>Research"] --> A2["rb-a1b.2<br>Prototype"]
  end
  T2("Alignment<br>(for Round 2)<br>Input: Records and history<br>from Round 1<br>Decide widget types and<br>the controls to assign")
  subgraph S2["Round 2: Coordinator 2 rb-k7m"]
    K1["rb-k7m.1<br>Implementation (UI)"] & K2["rb-k7m.2<br>Implementation (control)"] --> K3["rb-k7m.3<br>Review A"] & K4["rb-k7m.4<br>Review B"]
    K3 & K4 --> K5["rb-k7m.5<br>Integration"] --> K6["rb-k7m.6<br>Fixes"]
  end
  T1 --> S1 --> T2 --> S2
  classDef sync fill:#fff4e0,stroke:#d9822b
  class T1,T2 sync
```

When the necessary information is not yet available, the work is divided into several segments. I call these segments “rounds.” In this example, research and prototyping make up Round 1, while Round 2 proceeds to implementation, review, integration, and fixes. Before each round, there is an alignment session between people and agents. Before Round 1, it begins with the Issue; before Round 2, it begins with the records and history from Round 1. A dedicated agent is assigned to manage tasks in each round. In this article, I call this agent the coordinator, and each assignee launched by the coordinator a child.

The tasks are as follows.

- Alignment (for Round 1): Using the Issue as input, people and agents decide how to proceed with Round 1. Register and launch Coordinator 1.
- Round 1: Coordinator 1 `rb-a1b` manages its children.
  - Research `rb-a1b.1`: Investigate the DJI Payload SDK API (how a payload device receives operations from the remote controller).
  - Prototype `rb-a1b.2`: Create one custom widget with the Payload SDK, display it on the remote controller, and receive operations. This depends on the research results.
- Alignment (for Round 2): Using the records and history from Round 1 as input, people and agents decide the types of widgets to place on the remote controller and the controls to assign to their operations. Record the agreement as a specification, then register and launch Coordinator 2.
- Round 2: Coordinator 2 `rb-k7m` manages its children.
  - Implementation (UI) `rb-k7m.1`: Create the widgets displayed on the remote controller. Mock the control portion and verify the completion criteria using only the UI.
  - Implementation (control) `rb-k7m.2`: Control the payload device according to widget operations.
  - Review A `rb-k7m.3` and Review B `rb-k7m.4`: Review both implementations together. Two agents perform the reviews independently to reduce oversights.
  - Integration `rb-k7m.5`: Compare the results of the two reviews and decide whether to accept each finding. Use predefined criteria to determine how to handle out-of-scope findings and how far to address findings within scope.
  - Fixes `rb-k7m.6`

The Issue remains a single item, but there are now ten tasks including the coordinators. As the number of tasks grows, it becomes difficult to know who is responsible, how far work has progressed, and which task completions are being awaited. Sessions that begin later also need the history of what was discovered and decided in other tasks. Where should these records be placed so that both agents and people can verify and trace them?

## Where to Store Records

I compared the following three locations for storing records.

The first is GitHub Issues. I want Issues to remain the place where people read and write requirements and agreements, as before. If agent progress and history are also written in Issues, the information people use for decision-making gets buried there. In addition, Issues are remote, so each read and write by an agent takes time. When multiple agents write to the same Issue, it becomes difficult to tell which comments are records for which tasks.

The second is linking Markdown handoff files to one another. This is fast because it is local, but tracing the history requires opening files one by one and following links. You also cannot know who is responsible or how far work has progressed until opening the files. Since there is no schema, headings and fields vary by assignee.

The third option is BR. It stores assignees, statuses, and relationships in fixed fields, and provides a schema designed for tracing history along with an interface for reading and writing it.

| Perspective | GitHub Issue | Markdown links | BR |
|---|---|---|---|
| Ease of tracing history | △ Relationships between Issues can be linked, but creating an Issue for each task creates too many Issues | × Follow links in the body one at a time | ○ Typed relationships can be traced by ID |
| Ease of checking assignees and status | △ Assignees and statuses are at the Issue level, not the task level | × Cannot be known without reading the body | ○ Fixed fields allow listing and filtering |
| Speed | × Reads and writes remotely every time | ○ Local | ○ Local |
| Writing by multiple agents | × Records become mixed when writing to the same Issue | △ Records do not mix if files are separated | ○ Each task is claimed and written to by its assignee |

## What Is in the BR Ledger

BR is short for beads_rust, and its CLI name is `br`. It is a task ledger for agents, ported to Rust from [beads](https://github.com/gastownhall/beads). BR is simply a DB and has very few constraints imposed on its users. The following is what I verified using a BR 0.7.6 ledger.

### Storage Mechanism

The main ledger is `.beads/beads.db` (SQLite), which BR reads and writes. `.beads/issues.jsonl` is an export of its contents as text, with one task per line. JSONL can be used for sharing through Git, browsing with bv, and inspecting its contents. Only BR writes to the ledger; agents read and write it through the `br` command.

### Example of One Task

Using Review B `rb-k7m.4` from Round 2 as an example, the following shows one ledger entry in JSON. It is a formatted line from `issues.jsonl`, with some fields omitted. All values are fictional.

```json
{
  "id": "rb-k7m.4",
  "title": "[PL] #12 Review B of the implementation of remote-controller control",
  "issue_type": "task",
  "status": "closed",
  "priority": 2,
  "assignee": "review-b",
  "closed_at": "2026-11-20T06:42:10Z",
  "close_reason": "Recorded three findings in the review result",
  "description": "**Purpose:** Independently review the remote-controller control implementations `rb-k7m.1` (UI) and `rb-k7m.2` (control) against the agreed specification.\n\n**Completion criteria:**\n- ... (described later)",
  "notes": "worker-start: {\"run_id\": \"run_8f2c\", \"task_id\": \"task_51d0\", \"dispatch_id\": \"ctx_a93e\", \"purpose\": \"review\", \"requested\": {\"model\": \"claude-opus-5-5\"}, \"effective\": {\"model\": \"claude-opus-5-5\"}, \"status\": \"started\"}",
  "labels": ["issue:PL:12", "repo:PL"],
  "dependencies": [
    { "issue_id": "rb-k7m.4", "depends_on_id": "rb-k7m", "type": "parent-child" },
    { "issue_id": "rb-k7m.4", "depends_on_id": "rb-k7m.1", "type": "blocks" },
    { "issue_id": "rb-k7m.4", "depends_on_id": "rb-k7m.2", "type": "blocks" }
  ],
  "comments": [
    {
      "author": "review-b",
      "text": "**Result:**\n\n- Three findings (one critical, two minor).\n... (described later)",
      "created_at": "2026-11-20T06:40:31Z"
    }
  ],
  "created_at": "2026-11-20T05:58:02Z",
  "created_by": "coord-2",
  "updated_at": "2026-11-20T06:42:10Z"
}
```

The fields are easier to understand when read in the following groups.

| Group | Fields | Contents |
|---|---|---|
| Identification | `id`, `title`, `issue_type` | ID, title, and type. Child IDs are formed by adding a sequence number to the parent ID |
| Status | `status`, `priority`, `assignee`, `closed_at`, `close_reason` | Status, priority, assignee, completion timestamp, and reason |
| Body | `description`, `notes` | Description (Markdown with four fields) and supplementary information such as launch records |
| Classification | `labels` | Target repository and related Issue number |
| Relationships | `dependencies[]` (`issue_id`, `depends_on_id`, `type`) | Typed relationships with other tasks |
| Additions | `comments[]` (`author`, `text`, `created_at`) | Progress, results, questions, and answers added by assignees |
| Audit | `created_at`, `created_by`, `updated_at` | Creation and update timestamps and creator. In this example, the creator is Coordinator 2, which registered the child tasks |

### The Four Description Fields

I write `description` in Markdown with four fields: purpose, completion criteria, inputs, and records. The description of `rb-k7m.4` is as follows. Inputs and records contain paths within the workspace.

```markdown
**Purpose:** Independently review the remote-controller control implementations `rb-k7m.1` (UI) and `rb-k7m.2` (control) against the agreed specification.

**Completion criteria:**
- The widget types in the agreed specification and the controls assigned to operations have been compared with the implementation.
- The rationale, relevant location, and severity are recorded for each finding.
- Source code and configuration have not been changed (read-only).

**Inputs:**

- Agreed specification: `issues/br/rb-k7m/spec.md`
- Implementation (UI) result: `issues/br/rb-k7m.1/result.md`
- Implementation (control) result: `issues/br/rb-k7m.2/result.md`

**Records:**

- Review result: `issues/br/rb-k7m.4/review.md`
```

Completion criteria are divided into items that can be verified independently. Inputs are given role names and refer to agreed specifications and results from other tasks. Records contain only one summary of the outcome (`review.md` in this example). Detailed evidence such as logs can be traced from there.

### Example Comments

Comments are written briefly in the form of results, verification, and remaining items. Long evidence and rationale are placed in the Markdown specified under “Records” in the description.

```markdown
**Result:**

- Three findings (one critical, two minor).
- There is no reconnection handling when serial communication with the aircraft is lost. Based on the coordinator's response, this was separated into `rb-c3d` as outside the scope of this Issue.

**Verification:**

- Compared the widget types in the agreed specification and the controls assigned to operations with the implementation.

**Remaining items:**

- Whether to accept the findings will be decided by the integration task registered by the coordinator after both reviews are complete.
- See `review.md` for details.
```

### Four Types of Relationships

Relationships between tasks are stored using the following four `type` values. This article refers to them by the terms in parentheses.

| `type` | Term in this article | Direction and meaning of the record |
|---|---|---|
| `parent-child` | Parent-child | From child to parent. Represents a structure in which deliverables are divided, such as a coordinator and its children |
| `blocks` | Prerequisite | From successor to predecessor. The successor cannot begin until the predecessor is complete |
| `discovered-from` | Source | From a derived task to the task where it was discovered |
| `related` | Reference | From the referencing side to the referenced side. It is not a condition for starting work |

Because coordinators are also tasks, relationships between coordinators remain in the ledger as well. In this example, Coordinator 2 `rb-k7m` has Coordinator 1 `rb-a1b` as a prerequisite. In the ledger I actually use, coordinator tasks are also connected through prerequisites, sources, and references.

In the example, Implementation (UI) `rb-k7m.1` additionally has the past task `rb-e5f` (support for Application Binding) as a reference. Drawing all relationships in the example on one diagram produces the following. Arrows point from the side recording the relationship (`issue_id`) to the other party (`depends_on_id`). Arrows leaving and entering a box represent relationships for each task inside the box.

```mermaid
flowchart RL
  subgraph P1["Round 1 children"]
    A1["rb-a1b.1<br>Research"]
    A2["rb-a1b.2<br>Prototype"]
  end
  A["rb-a1b<br>Coordinator 1"]
  subgraph P2["Round 2 children"]
    subgraph IM["Implementation"]
      K1["rb-k7m.1<br>Implementation (UI)"]
      K2["rb-k7m.2<br>Implementation (control)"]
    end
    subgraph RV["Review"]
      K3["rb-k7m.3<br>Review A"]
      K4["rb-k7m.4<br>Review B"]
    end
    K5["rb-k7m.5<br>Integration"]
    K6["rb-k7m.6<br>Fixes"]
  end
  K["rb-k7m<br>Coordinator 2"]
  C3["rb-c3d<br>Reconnection handling"]
  E5["rb-e5f<br>Past support for Application Binding"]
  P1 -->|"parent-child"| A
  P2 -->|"parent-child"| K
  A2 -->|"blocks"| A1
  K -->|"blocks"| A
  RV -->|"blocks"| IM
  K5 -->|"blocks"| RV
  K6 -->|"blocks"| K5
  C3 -.->|"discovered-from"| K4
  K1 -.->|"related"| E5
  K ~~~ P1
```

If you retrieve a task by specifying a single ID, you get its status, assignee, relationships, and the location of its records. You can understand both the history and current status without opening Markdown files.

The ledger contents can also be viewed with [bv](https://github.com/Dicklesworthstone/beads_viewer), a browsing tool. The following two images show bv opened on a fictional ledger containing only the examples in this article. The first image shows `rb-c3d` selected in the list on the left. The four description fields and a relationship-tracing view (Dependency Graph) appear on the right. Tracing from `rb-c3d` displays all four relationship types—source, parent-child, prerequisite, and reference—on one screen.

![Screen showing a fictional example ledger opened in bv, with rb-c3d selected in the list and its description and relationships displayed](/img/blogs/2026/1217_br-orca-agent-workflow/bv-list.png)

The second image shows tasks from the same ledger arranged by status.

![Screen showing a fictional example ledger opened in bv, with tasks arranged by status](/img/blogs/2026/1217_br-orca-agent-workflow/bv-board.png)

## From Plans to BR Tasks

Before using BR, people decided on tasks of a size they could grasp and passed them to agents. Agents create a plan before beginning work. It was difficult to trace afterward what work had been performed within a plan.

Since starting to try BR, I have further divided those tasks into BR tasks. Each divided task has its own assignee and records, leaving the work history for each task.

In the example, I previously handed over one task: “Control the payload device through operations from the remote controller.” Everything from research through fixes was contained in a single plan. Now, research, prototyping, implementation, review, integration, and fixes are each separate BR tasks.

There is another difference when something outside the scope of an Issue is discovered during work. When proceeding with a plan, people had to decide each time where to leave such remaining items. One option is to decide in advance to register them as GitHub Issues, but sometimes you want to analyze and align on their contents before posting them. Now, I have decided that remaining items should also be registered in the ledger, so agents can proceed to register them on their own. In the example, Review B found that reconnection handling was missing. The coordinator judged it to be out of scope and registered it as a separate task, `rb-c3d`. Since `rb-c3d` remains in the ledger without an assignee, both people and agents recognize it as a remaining item. At a convenient point, such as a work milestone, `rb-c3d` can be passed to another session for alignment and a decision can be made on whether to register it as an Issue. Since it can be traced from its source, `rb-k7m.4`, the history of how it was discovered is not lost.

## BR Handles State; Orca Handles Events

The BR ledger is static. It can record who does what next, but it cannot launch someone or notify someone that work has finished. I assign this role to Orca. BR handles state, while Orca handles events.

The overall structure is as follows.

```mermaid
flowchart TB
  subgraph ORCA["Orca (launching and notification)"]
    C["Coordinator<br>Dedicated to management<br>Launches, checks, and releases children"]
    K1["Research"]
    K2["Implementation"]
    K3["Review"]
    K4["Integration"]
    C <--> K1 & K2 & K3 & K4
  end
  BR[("BR ledger<br>Assignees, statuses, relationships<br>Record locations")]
  C <--> BR
  K1 & K2 & K3 & K4 <--> BR
  linkStyle 0,1,2,3 stroke:#1565c0,stroke-width:2px
  linkStyle 4,5,6,7,8 stroke:#2e7d32,stroke-width:2px
```

The blue arrows inside the Orca box represent communication through the Orca CLI, while the green arrows between it and the BR ledger represent communication through the BR CLI. The details of launching and notifications are explained in the next section.

When introducing Orca, parallelizing agents with worktrees is likely often the main subject. In this operation, I use Orca less for parallelization and more as the foundation for coordination between agents.

## Coordination Example: From Implementation Through Review and Integration

Here, I will show BR and Orca coordination as a single flow in Round 2 of the example. The flow of multiple independent reviews and integration itself is common orchestration that can be built using Orca alone, without BR. What I want to show is what BR and Orca each handle within that flow.

The alignment session launches Coordinator 2 `rb-k7m`, and the coordinator launches the children for implementation, review, integration, and fixes in sequence. Along the way, Review B asks the coordinator a question. The items in parentheses on arrows are the subcommands from Orca 1.4.245 that I use (`worker_done` alone is a type of message that notifies completion). For details, see the official [orchestration documentation](https://orca.dev/docs/cli/orchestration).

```mermaid
sequenceDiagram
  participant S as Alignment<br/>session
  participant C as Coordinator 2<br/>rb-k7m
  participant B as BR<br/>ledger
  participant O as Orca
  participant K as Children<br/>Implementation, review,<br/>integration, fixes
  S->>B: Register coordinator task (write agreed specification in inputs)
  S->>O: Launch coordinator (agent launch)
  O->>C: Launch in a new tab (ID only)
  C->>B: Claim assignment
  C->>B: Register implementation rb-k7m.1
  C->>O: Launch implementation rb-k7m.1 (orchestration worker-start)
  O->>K: Launch (ID only)
  C->>O: Wait for completion or questions (orchestration check --wait)
  K->>B: Read inputs and claim assignment
  K->>B: Write results and record completion
  K->>O: Notify completion (worker_done)
  O->>C: Deliver
  C->>B: Read status, deliverables, and completion
  C->>O: Release child (orchestration worker-release)
  Note over C,K: Register and launch implementation rb-k7m.2, review A rb-k7m.3, and B rb-k7m.4<br/>using the same procedure
  K->>O: Review B asks a question (orchestration ask)
  O->>C: Deliver
  C->>B: Register out-of-scope reconnection handling as rb-c3d
  C->>O: Reply (orchestration reply)
  O->>K: Deliver
  Note over C,K: After both reviews are complete, proceed with integration rb-k7m.5,<br/>then fixes rb-k7m.6 using the same procedure
```

The question in the example concerns reconnection handling. Review B asks, “There is no reconnection handling when serial communication with the aircraft is lost; should this be included as a finding?” The coordinator checks the agreed specification and answers, “This is outside the scope of this Issue.” The question-and-answer history remains in the comments for Review B.

### Launch Using Only an ID and Verify Through Notifications

In the “Launch (ID only)” step in the diagram, the child receives only the BR ID and a preamble inserted by Orca. The preamble includes instructions such as how to send notifications. The only task-specific content is the ID.

```text
(Preamble inserted by Orca: how to send completion notifications and questions, etc.)

=== TASK ===
rb-k7m.4
```

Children collect their inputs from BR and the files indicated by “Inputs” in the BR description, such as the agreed specification and results from other tasks. Because history is not copied into launch instructions, omissions or distortions caused by transcription and summarization do not occur.

When children finish work, they record completion in BR and then notify completion through Orca. The completion notification does not contain the body of the deliverable. When the coordinator receives a notification, it verifies the status, deliverable, and completion in BR before proceeding.

Recording in BR and invoking Orca are combined into a single operation in a custom operational CLI. For example, when launching a child, one invocation launches the child through Orca and records the launch in the child's BR entry. This prevents records from being omitted even if the coordinator mixes up the procedure.

### Children Read Deliverables from the Ledger

The coordinator gives the next child the location of the records, and the child reads the previous child’s deliverables directly from there. For example, when registering a fixes task, the coordinator checks the integration status and the comment summary, then writes the path of the integration records in the fixes task’s “Inputs.” The assignee for fixes directly reads the integration results and the original findings from those inputs. The coordinator does not transcribe and pass on records or diffs. Because the coordinator is dedicated to management and does not retain implementation details, it is less likely to degrade even over a long sequence of work.

You might think a ledger is unnecessary if the coordinator remembers all child progress. However, the coordinator is also just one session, so it loses what it remembers when reaching context limits or when the session ends. Coordinators also change when the round changes, and the next alignment session begins from the records of the previous round. What a coordinator learns through monitoring is kept in the ledger rather than in the coordinator’s memory.

## Agents Have Found It Easier to Work

Previously, the next session read the history summarized in Markdown handoffs. Now, the BR ledger provides the starting point, and relationships between tasks can be traced. Summaries are available in BR comments, and only tasks requiring details need to read the Markdown under “Records.” The amount of reading needed to trace history is limited to what is necessary.

Launching and passing IDs are handled by agents in coordinator or alignment sessions, reducing manual effort for people. More importantly, though, I believe agents have found it easier to work. Because inputs are consolidated in the ledger and files referenced by the ledger, every assignee can begin work using the same procedure.

I also feel that creating tasks in BR makes it possible to separate how tasks are divided from who is assigned. The example implementations `rb-k7m.1` and `rb-k7m.2`, and the fixes task `rb-k7m.6`, are separate tasks. However, sometimes the agent that implemented the work continues on to handle the fixes, while other times a new agent handles them. I decide which approach to take based on the contents of the task. When continuing with the same agent, I do not release it after implementation and instead give it the fixes task.

## Conclusion

The locations for preserving progress and connections in history changed as follows before using BR (left) and after using it (right).

```mermaid
flowchart LR
  subgraph BEFORE["Before"]
    CL["Progress within a plan<br>[x] Research<br>[x] Prototype<br>…"]
    LN["Links between handoff<br>Markdown files<br>From the prototype<br>handoff to the<br>research handoff"]
  end
  subgraph AFTER["BR: SQLite task records"]
    ST["Status fields<br>status<br>rb-a1b.1: closed<br>rb-a1b.2: closed<br>…"]
    DP["Relationship fields<br>dependencies[]<br>rb-a1b.2 → rb-a1b.1<br>type: blocks"]
  end
  CL -->|"Progress"| ST
  LN -->|"Connections in history"| DP
```

Progress inside plans and links between Markdown files have become fields in ledger task records.

BR has a schema and interface designed for tracing history, while imposing very few constraints on its users. Therefore, it does not have to be combined only with Orca; it can also be used with other tools or custom systems. In the current operation, BR handles state and Orca handles events, while Orca messages can remain lightweight signals that point to BR.

Until now, my interest had focused on maintaining conventions and skills read by agents. After trying BR, I was reminded of the importance of tools that make it easier for agents to work, such as the ledger DB and custom operational CLI.
