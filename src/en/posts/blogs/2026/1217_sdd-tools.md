---
title: >-
  How Five Spec-Driven Development (SDD) Tools, Including Spec Kit and OpenSpec,
  Prevent Drift from Specifications
author: kiyohito-ito
date: 2026-12-17T00:00:00.000Z
tags:
  - 仕様駆動
  - SDD
  - Spec Kit
  - Kiro
  - OpenSpec
  - AIエージェント
image: true
translate: true

---

Hello, I’m Ito from the Digital Architecture Division.

The other day, I used a tool called [AI-DLC](https://github.com/awslabs/aidlc-workflows) to add a feature to an existing application whose internals I knew nothing about. The feature uploads an Excel file and registers line items. It was completed from frontend to backend in about three hours, and I was impressed!

AI-DLC is a tool for Spec-Driven Development (hereafter, SDD). All I did was answer the questions asked by the AI agent. That alone allowed the AI agent to define the specifications and proceed all the way through implementation.

However, afterward, the question became, “How do we review this?” Building things has become faster. But in the end, people still have to read everything to determine whether what was built is correct. So, I looked into what five SDD tools do to build according to requirements, focusing on the aspects I was curious about.

- [Do they all follow the same process for writing specifications?](#仕様を書く手順はどれも同じ？)
- [How do they ask about ambiguities?](#あいまいなところをどう聞く？)
- [Where is context written, and who uses it?](#背景はどこに書き誰が使う？)
- [How are tests linked to requirements?](#テストと要件をどう対応付ける？)
- [Do they check whether what was built matches the specifications?](#作ったものが仕様に合うかをチェックする？)
- [Do they check whether existing behavior has been broken?](#今の振る舞いを壊していないかを見る？)
- [What about existing systems?](#既存のシステムでは？)

To state the conclusion first, all five tools had features for checking whether what was built matches the specifications. However, few had features that go as far as checking whether tests actually verify the requirements, so that remains for human review.

Claude Code, an AI agent, researched and tried these tools based on information available as of October 20, 2026. Another AI agent looked for errors, and I also reviewed them briefly. Please verify them in your own environment before adopting any of them.

## Which tools did I compare?

I compared five well-known SDD tools that are still actively maintained. Since Kiro’s source code is not publicly available, I evaluated it based on its documentation. The versions reviewed were as follows:

- [Spec Kit](https://github.com/github/spec-kit) v1.2.2
- [Kiro](https://kiro.dev/docs/specs/) IDE 1.4.0
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) v1.14.3
- [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) v6.12.4 (hereafter, BMAD; test module TEA v3.2.0)
- [AI-DLC](https://github.com/awslabs/aidlc-workflows) v2.11.1

In all five tools, an AI agent first writes documents such as requirements and designs, then writes code based on those documents. They differ in two ways: the scope they cover and which documents they call specifications.

![Diagram of the workflows of the five tools and the documents they call specifications. The specifications of Spec Kit and OpenSpec do not include design, while Kiro's specifications consist of three documents: requirements, design, and tasks.](/img/blogs/2026/1217_sdd-tools/spec-scope.svg)

In this article, I also refer to the documents each tool calls specifications as specifications.

## Do they all follow the same process for writing specifications?

All tools follow the same process from writing requirements through tasks to implementation. Some tools allow the design phase to be skipped when the change is small. The differences appeared in how they prevent errors in specifications. There were two approaches: asking people about ambiguities and writing the purpose of the specifications.

![All tools write tasks from requirements and then implement them. The differences are in how they write the purpose of specifications and how they ask about ambiguities.](/img/blogs/2026/1217_sdd-tools/spec-and-build.svg)

If ambiguities are not asked about, the AI agent proceeds after deciding the missing parts of the specifications itself. If the purpose is documented, both humans and AI reviews—where an AI agent reads deliverables and returns feedback—can notice when specifications have drifted from their purpose. In this article, I collectively call purposes and reasons “context.” The next two sections examine how tools ask questions and how they write context.

## How do they ask about ambiguities?

Every tool has a mechanism for asking people about ambiguities. There are three ways of asking, each with different strengths.

![Diagram that divides tools and phases into three groups based on whether they have a list of perspectives and conditions for asking people, then shows how they ask questions and where answers are written back.](/img/blogs/2026/1217_sdd-tools/clarify-tools.svg)

Having a list of perspectives makes it possible to look for omissions from the same viewpoints every time. Without such a list, tools can ask deeper questions according to the flow of the discussion. Defining conditions for asking people can limit the number of questions.

For decisions made without asking, BMAD and AI-DLC attach tags such as `[ASSUMPTION]`. When people review specifications, they can use these tags to narrow down what to examine.

## Where is context written, and who uses it?

All tools define sections or fields for writing context. They differ in two ways: the unit at which context is written and whether the context that has been read is used for evaluation.

![Diagram showing, for each tool, whether sections or fields for writing context exist at the product-wide, feature-or-change-wide, or user-story level.](/img/blogs/2026/1217_sdd-tools/why-units.svg)

The larger the unit, the more work the context reaches. For example, the product purpose written in `product.md` in Kiro’s [steering](https://kiro.dev/docs/steering/) is read by the AI agent for every task.

Only the AI reviews in BMAD and AI-DLC include instructions telling them to assess whether deliverables align with the context.

![Diagram comparing BMAD build—a skill that proceeds from a request through implementation and review—and AI-DLC, showing a flow in which the AI agent writes context and an AI review evaluates whether deliverables align with it.](/img/blogs/2026/1217_sdd-tools/why-review.svg)

The other three tools could likely be used in the same way by passing their context sections to AI reviews.

## How are tests linked to requirements?

When extensions are included, all tools link requirements and tests. The linking methods fall into two categories: carrying requirement IDs through to tests, and having an AI agent read the specifications and tests to associate them.

![Diagram showing, for each tool, how requirements and tests are linked and who finds requirements with no corresponding tests. Spec Kit's v-model extension and AI-DLC find them with tool programs.](/img/blogs/2026/1217_sdd-tools/trace-flow.svg)

When linked by IDs, you can follow a traceability matrix or annotations to find the tests for a given requirement.

However, even if they are linked, it does not necessarily mean that the tests verify the requirements. Even when I wrote a test that checked nothing in AI-DLC’s traceability matrix, it passed AI-DLC’s check. This check does not inspect the contents of tests.

There are also features that can detect tests that check nothing. The [trace](https://github.com/bmad-code-org/bmad-method-test-architecture-enterprise/blob/v3.2.0/skills/bmad-tea-trace/steps-c/step-03-map-criteria.md#1a-tests-that-name-a-criterion-without-establishing-it) feature in BMAD’s test module, TEA, has an AI agent compare test assertions with requirement statements, and does not count tests that fail to verify the requirement. However, the evaluation is still made by an AI agent.

## Do they check whether what was built matches the specifications?

All five tools had features for checking whether what was built matches the specifications. There are two ways to check. One is to run tests. The other is to have an AI agent read the code and compare it with the specifications. Among the tools that run tests, Kiro and BMAD create tests from specifications.

![Diagram showing that Kiro, BMAD, and AI-DLC verify by running tests, while Spec Kit and OpenSpec compare code and specifications without running tests. Kiro and BMAD create tests from specifications.](/img/blogs/2026/1217_sdd-tools/check-ways.svg)

Kiro derives properties—conditions that hold for any input—from requirements, turns them into [property-based tests](https://kiro.dev/docs/specs/correctness/), and runs them with many inputs. BMAD’s TEA creates acceptance tests from acceptance criteria before implementation. AI-DLC runs tests and compares expected and actual results in a table for each objective.

Spec Kit’s [converge](https://github.com/github/spec-kit/blob/v1.2.2/templates/commands/converge.md)—a command that compares code with specifications after implementation—looks for discrepancies between the code and each requirement. OpenSpec’s [verify](https://github.com/Fission-AI/OpenSpec/blob/v1.14.3/docs/commands.md#opsxverify)—a command that verifies whether the implementation matches the change documents—points out omissions and errors. Since neither runs tests, their results are limited to advice.

## Do they check whether existing behavior has been broken?

Most tools run tests after making changes to check whether existing behavior has been broken.

![Diagram showing, for each tool, what is run before and after changes. BMAD TEA's guide and AI-DLC run tests before changes to establish a baseline.](/img/blogs/2026/1217_sdd-tools/regression-checks.svg)

BMAD TEA’s [guide](https://github.com/bmad-code-org/bmad-method-test-architecture-enterprise/blob/v3.2.0/docs/how-to/brownfield/use-tea-with-existing-tests.md#for-refactoring-regression-safety) and AI-DLC’s [guide](https://github.com/awslabs/aidlc-workflows/blob/v2.11.1/core/knowledge/aidlc-shared/brownfield.md) recommend running tests before changes as well to establish a baseline. With a baseline, you can distinguish between tests that were already failing and tests broken by the current change.

Another approach is to write down and provide the behavior that must be preserved in advance. Kiro’s [bug-fix specifications](https://kiro.dev/docs/specs/bugfix-specs/) write behavior that must not change in a form that can be checked by tests. Spec Kit’s [guide](https://github.com/github/spec-kit/blob/v1.2.2/docs/guides/existing-projects.md) recommends that people write behavior that must not change into their requests.

## What about existing systems?

When adding functionality to an existing system, as in the experience described at the beginning, it is important whether the tool proceeds with an understanding of the current code and business rules. Only AI-DLC had a process intended for existing systems. The other four follow the same process as when building something new, reading the relevant code along the way.

![Diagram showing that only AI-DLC has a process for existing systems. OpenSpec and BMAD read code for every change, Kiro reads code in Plan mode, and Spec Kit does not read code before writing specifications.](/img/blogs/2026/1217_sdd-tools/keep-behavior-ways.svg)

If source files exist, AI-DLC treats the target as an existing system and first reads the entire codebase. It then creates documents for the architecture, APIs, and so on, and uses them when defining requirements. OpenSpec and BMAD read the code relevant to each change. Spec Kit does not read code before writing specifications. Kiro reads existing code in [Plan mode](https://kiro.dev/docs/specs/plan/) before creating a plan. Plan mode is an approach that does not create specification documents.

## Summary

All five tools have checking features, but few go as far as checking whether tests actually verify requirements, leaving that to human review. BMAD TEA’s trace examines test contents, but an AI agent makes the evaluation, while AI-DLC’s checks do not inspect test contents.

Of the five, the tool I would most like to use is AI-DLC. The main reason is that I can entrust work to it with confidence. Even for an existing application whose internals I do not know, as described at the beginning, AI-DLC reads the current code before defining requirements. Because it runs tests before and after making changes, it can also distinguish what was broken by the current change.

Have you found an SDD tool you would like to try?
