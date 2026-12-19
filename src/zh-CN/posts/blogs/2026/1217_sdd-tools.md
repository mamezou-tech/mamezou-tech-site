---
title: 调查了 Spec Kit、OpenSpec 等 5 个规格驱动开发（SDD）工具如何防止与规格产生偏差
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

大家好，我是数字架构事业部的伊藤。

前些天，我使用了名为 [AI-DLC](https://github.com/awslabs/aidlc-workflows) 的工具，为一个完全不了解内部结构的现有应用程序添加了功能。这是一个上传 Excel 并登记明细的功能。从前端到后端，大约 3 小时就完成了，让我十分感动！

AI-DLC 是一款规格驱动开发（Spec-Driven Development，以下简称 SDD）工具。我只是不断回答 AI 智能体提出的问题。仅此而已，AI 智能体就决定了规格，并推进到了实现阶段。

不过，之后就出现了“那该如何审查？”的问题。开发变快了，但做出来的东西是否正确，归根结底还是只能由人完整阅读确认。因此，我从一些关注的角度调查了 5 个 SDD 工具为了按需求完成开发做了什么。

- [编写规格的步骤都一样吗？](#仕様を書く手順はどれも同じ？)
- [如何询问不明确的地方？](#あいまいなところをどう聞く？)
- [背景写在哪里，由谁使用？](#背景はどこに書き誰が使う？)
- [如何将测试与需求关联起来？](#テストと要件をどう対応付ける？)
- [会检查做出来的东西是否符合规格吗？](#作ったものが仕様に合うかをチェックする？)
- [会确认是否破坏了现有行为吗？](#今の振る舞いを壊していないかを見る？)
- [那么现有系统呢？](#既存のシステムでは？)

先说结论：这 5 个工具都具备确认做出来的内容是否符合规格的功能。不过，能够检查测试是否真的验证了需求的功能较少，这部分仍然留给人工审查。

本文基于截至 2026 年 10 月 20 日的信息，由 AI 智能体 Claude Code 进行了调查和试用。另一个 AI 智能体寻找了错误，我本人也进行了粗略浏览。采用时请在您自己的环境中进行确认。

## 比较了哪些工具？

比较的是 5 个知名且目前仍在持续维护的 SDD 工具。由于 Kiro 未公开源代码，因此根据文档进行了判断。查看的版本如下。

- [Spec Kit](https://github.com/github/spec-kit) v1.2.2
- [Kiro](https://kiro.dev/docs/specs/) IDE 1.4.0
- [OpenSpec](https://github.com/Fission-AI/OpenSpec) v1.14.3
- [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) v6.12.4（以下简称 BMAD。测试模块 TEA v3.2.0）
- [AI-DLC](https://github.com/awslabs/aidlc-workflows) v2.11.1

这 5 个工具都会先由 AI 智能体编写需求、设计等文档，再基于这些文档编写代码。区别在于负责的范围，以及将哪些文档称为规格这两点。

![展示 5 个工具的推进方式及被称为规格的文档的图。Spec Kit 和 OpenSpec 的规格不包含设计，Kiro 的规格由需求、设计、任务三部分组成](/img/blogs/2026/1217_sdd-tools/spec-scope.svg)

本文中也将各工具称为规格的文档称为规格。

## 编写规格的步骤都一样吗？

从需求编写任务到实现，这些工具的流程都相同。如果变更较小，有些工具可以省略设计。出现差异的是防止规格错误的方法。这里有两种做法：向人询问不明确的地方，以及编写规格的目的。

![所有工具都会从需求编写任务并进行实现。差异体现在规格目的的写法以及询问不明确之处的方式上](/img/blogs/2026/1217_sdd-tools/spec-and-build.svg)

如果不询问不明确的地方，规格中缺失的部分就会按照 AI 智能体的决定继续推进。如果写明了目的，无论是人还是 AI 审查（AI 智能体阅读产出物并返回指摘），都能发现规格是否偏离了目的。本文将目的和理由统称为背景。接下来会在两个章节中依次介绍询问方式和背景的写法。

## 如何询问不明确的地方？

所有工具都具备向人询问不明确之处的机制。询问方式有 3 种，各自擅长的方面不同。

![按是否有视角清单、是否有向人询问的条件，将工具和阶段分为三类，并列展示询问方式及写回答案的位置的图](/img/blogs/2026/1217_sdd-tools/clarify-tools.svg)

拥有视角清单，就能每次从相同的视角查找遗漏。没有清单时，则可以配合对话流程进行深入询问。预先确定向人询问的条件，就能控制提问数量。

对于未经询问便作出决定的部分，BMAD 和 AI-DLC 会添加标签（如 `[ASSUMPTION]`）。人在审查规格时，可以以标签为线索，聚焦需要查看的部分。

## 背景写在哪里，由谁使用？

所有工具都规定了编写背景的章节或项目。差别在于编写背景的粒度，以及是否会将读取到的背景用于判断。

![按工具列出用于编写背景的章节或项目位于产品整体、功能或变更整体、用户故事这三种粒度中的哪一种的图](/img/blogs/2026/1217_sdd-tools/why-units.svg)

粒度越大，背景就越能传达给更多工作。例如，写在 Kiro 的 [steering](https://kiro.dev/docs/steering/) 中 `product.md` 里的产品目的，会被 AI 智能体在任何工作中读取。

只有 BMAD 和 AI-DLC 的 AI 审查会在提示词中写明：应判断产出物是否符合背景。

![展示 AI 智能体编写背景，并由 AI 审查判断产出物是否符合背景的流程图，分别以 BMAD 的 build（从请求推进到实现和审查的技能）及 AI-DLC 展示](/img/blogs/2026/1217_sdd-tools/why-review.svg)

即使是其他 3 个工具，只要在 AI 审查中传入背景章节，看起来也可以采用相同的使用方式。

## 如何将测试与需求关联起来？

如果包含扩展功能，所有工具都会将需求与测试关联起来。关联方法可分为两类：一类是将需求 ID 一直带到测试中，另一类是由 AI 智能体读取规格和测试后进行关联。

![按工具列出需求与测试的关联方法，以及由谁发现未关联需求的图。通过工具程序发现的是 Spec Kit 的扩展 v-model 和 AI-DLC](/img/blogs/2026/1217_sdd-tools/trace-flow.svg)

如果通过 ID 进行关联，就可以沿着对应表或注释找到该需求对应的测试。

不过，即使已经建立关联，也不代表测试真的验证了需求。即使在 AI-DLC 的对应表中写入一个什么都不检查的测试，AI-DLC 的检查依然能够通过。这个检查不会查看测试的内容。

也有能够识别什么都不检查的测试的功能。BMAD 的测试模块 TEA 的 [trace](https://github.com/bmad-code-org/bmad-method-test-architecture-enterprise/blob/v3.2.0/skills/bmad-tea-trace/steps-c/step-03-map-criteria.md#1a-tests-that-name-a-criterion-without-establishing-it) 会让 AI 智能体将测试中的 assert 与需求文字进行对照，不会将没有验证需求的测试计入其中。不过，作出判断的仍是 AI 智能体。

## 会检查做出来的东西是否符合规格吗？

这 5 个工具都具备确认做出来的内容是否符合规格的功能。确认方式有两种。一种是运行测试进行确认，另一种是由 AI 智能体阅读代码并与规格进行对照。运行测试的工具中，Kiro 和 BMAD 会根据规格创建测试。

![展示 Kiro、BMAD、AI-DLC 通过运行测试进行确认，Spec Kit 和 OpenSpec 不运行测试而是对照阅读代码与规格的图。Kiro 和 BMAD 会根据规格创建测试](/img/blogs/2026/1217_sdd-tools/check-ways.svg)

Kiro 会从需求中提取属性（无论什么输入都应成立的条件），将其转化为[基于属性的测试](https://kiro.dev/docs/specs/correctness/)，并针对大量输入运行测试。BMAD 的 TEA 会根据验收条件，在实现之前创建验收测试。AI-DLC 会运行测试，并针对每个目标将预期结果和实际结果制成表格进行比对。

Spec Kit 的 [converge](https://github.com/github/spec-kit/blob/v1.2.2/templates/commands/converge.md)（实现后将代码与规格对照的命令）会按每项需求查找与代码之间的偏差。OpenSpec 的 [verify](https://github.com/Fission-AI/OpenSpec/blob/v1.14.3/docs/commands.md#opsxverify)（确认实现是否符合变更文档的命令）会指出遗漏和错误。二者都不运行测试，因此结果仅限于建议。

## 会确认是否破坏了现有行为吗？

大多数工具都会在变更后运行测试，确认是否破坏了现有行为。

![按工具列出变更前和变更后分别运行什么的图。会在变更前运行测试以获取基准的是 BMAD 的 TEA 指南和 AI-DLC](/img/blogs/2026/1217_sdd-tools/regression-checks.svg)

建议在变更前也运行测试以获取基准的是 BMAD 的 TEA [指南](https://github.com/bmad-code-org/bmad-method-test-architecture-enterprise/blob/v3.2.0/docs/how-to/brownfield/use-tea-with-existing-tests.md#for-refactoring-regression-safety)和 AI-DLC 的[指南](https://github.com/awslabs/aidlc-workflows/blob/v2.11.1/core/knowledge/aidlc-shared/brownfield.md)。有了基准，就能区分之前就已失败的测试和本次变更导致损坏的测试。

也有先写下并传递需要保持的行为的方法。Kiro 的[缺陷规格](https://kiro.dev/docs/specs/bugfix-specs/)会将不能改变的行为写成可以用测试检查的形式。Spec Kit 的[指南](https://github.com/github/spec-kit/blob/v1.2.2/docs/guides/existing-projects.md)建议由人将不能改变的行为写入请求中。

## 那么现有系统呢？

如开头的体验所示，向现有系统添加功能时，会在意工具是否会基于当前代码和业务规则推进。只有 AI-DLC 具备面向现有系统的流程。其他 4 个工具与新建时采用相同流程，并在过程中读取相关代码。

![展示只有 AI-DLC 具备面向现有系统的流程的图。OpenSpec 和 BMAD 会在每次变更时读取代码，Kiro 会在 Plan 模式下读取代码，Spec Kit 在编写规格前不会读取代码](/img/blogs/2026/1217_sdd-tools/keep-behavior-ways.svg)

AI-DLC 如果发现有源代码文件，就会将其视为现有系统，并先读取全部代码。然后从中创建架构、API 等文档，并在确定需求时使用。OpenSpec 和 BMAD 会在每次变更时读取相关代码。Spec Kit 在编写规格之前不会读取代码。Kiro 会在 [Plan 模式](https://kiro.dev/docs/specs/plan/)下读取现有代码后再制定计划。Plan 模式是一种不创建规格文档的推进方式。

## 总结

这 5 个工具都具备检查功能，但能够检查测试是否真的验证了需求的功能较少，这部分仍然留给人工审查。BMAD 的 TEA 的 trace 会查看测试内容，但作出判断的是 AI 智能体；AI-DLC 的检查则不会查看测试内容。

比较这 5 个工具后，我最想尝试使用的是 AI-DLC。最大的原因是可以放心交给它处理。即使是像开头那样不了解内部结构的现有应用程序，AI-DLC 也会先读取当前代码，再确定需求。由于会在变更前后运行测试，因此也能识别出本次变更破坏的部分。

各位找到想要尝试使用的 SDD 工具了吗？
