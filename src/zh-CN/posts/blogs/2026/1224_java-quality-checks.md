---
title: 调查了在 Java Web 应用程序开发中能够将质量自动检查到何种程度
author: kiyohito-ito
date: 2026-12-24T00:00:00.000Z
tags:
  - java
  - 品質
  - テスト
  - Security
  - CI/CD
  - AIエージェント
image: true
translate: true

---

大家好，我是数字架构事业部的伊藤。

前些天，我使用了名为 [AI-DLC](https://github.com/awslabs/aidlc-workflows)（AWS 公开的一套让 AI 智能体推进开发流程的规则集）的工具，让它为一个我完全不了解内部结构的现有应用程序添加功能。功能是上传 Excel 并登记明细。它从前端到后端大约 3 小时就完成了，令人感动！

但是，我无法判断做出来的东西质量是否良好。如果让人把所有代码都读一遍，3 小时完成开发的速度优势就无法发挥出来。因此，我调查了应该检查什么，以及哪些部分能够交给机器检查。

- [应该检查什么？](#应该检查什么？)
- [使用现有工具能检查到什么程度？](#使用现有工具能检查到什么程度？)
- [剩余部分自制检查能覆盖到什么程度？](#剩余部分自制检查能覆盖到什么程度？)
- [即便如此还会剩下什么？](#即便如此还会剩下什么？)

检查清单聚焦于在 GitHub 上开发的应用程序质量。

本文基于截至 2026 年 11 月 22 日的信息，由 AI 智能体 Claude Code 进行了调查和验证。另一个 AI 智能体负责查找错误，我本人也进行了粗略审阅。实际采用时，请在您自己的环境中进行确认。

## 应该检查什么？

我参考已公开的质量列表制作了一份检查清单。因为如果仅凭自己想到什么就列什么，容易出现遗漏或偏差。

| 参考的列表 | 内容 | 参考的检查项数量 |
|---|---|---|
| [OWASP ASVS 5.0](https://github.com/OWASP/ASVS/tree/v5.0.0) | 应用程序安全性 | 223 |
| ISO/IEC 25010:2023 | 质量框架 | 77 |
| [CWE](https://cwe.mitre.org/) | 安全弱点 | 61 |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) | 无障碍性 | 54 |
| [非功能性需求等级 2018](https://www.ipa.go.jp/archive/digital/iot-en-ci/jyouryuu/hikinou/ent03-b.html) | 性能、可用性、运维 | 42 |
| [OWASP Top 10:2025](https://top10.owasp.org/2025/) | 安全风险 | 31 |
| [OpenSSF Scorecard](https://github.com/ossf/scorecard/blob/main/docs/checks.md) | 供应链 | 17 |
| [Orthogonal Defect Classification](https://doi.org/10.1109/32.177364) | 缺陷类型 | 14 |
| [The Twelve-Factor App](https://12factor.net/) | 配置、日志、结束方式 | 9 |
| [NIST SSDF 1.1](https://csrc.nist.gov/pubs/sp/800/218/final) | 安全开发机制 | 3 |
| [SLSA v1.2](https://slsa.dev/spec/v1.2/) | 构建和源代码的溯源信息 | 3 |

按一次检查即可得出合格与否的粒度拆分后，共得到 453 个检查项。由于一个项目有时会参考多个列表，因此与表中数量的总和并不一致。检查清单放在了 [checklist.csv](/img/blogs/2026/1224_java-quality-checks/checklist.csv) 中。针对每个项目，记录了质量特性、适用条件、开发对象、检查方法（现有工具、自制或人工）、检查方式（现有工具的规则或自制检查的制作方法）以及出处。

大家实际浏览后会有什么印象呢？例如，其中包含如下项目：

- 代码不得调用语言或库标记为已弃用的 API
- 部署的产物中不得包含版本管理信息（如 `.git`）
- 已定义的重要操作（与认证相关属性的修改、转账等），必须在通过此前确定方式的再次认证后才能执行
- 获取多个锁的代码，无论位于何处都必须按预先确定的相同顺序获取锁

前两个是基础项目，后两个则是遗漏后可能造成重大问题的项目。起初我被 453 这个数字震撼了。不过，其中也包含了平时在评审中关注的大部分视角，因此我觉得很有用。

为了了解整体情况，我按照质量特性和开发对象两个维度进行了汇总。开发对象表示该项目应当实现在哪个位置，包括以下 5 类：

- 应用程序功能：各个功能的代码
- 应用程序基础设施：框架和通用组件
- 基础设施：服务器和容器的定义
- 开发基础设施：CI 和仓库
- 运维基础设施：监控和日志存储位置

结果如下。

![按质量特性和开发对象统计 453 个项目的图。质量特性中安全性以 261 项最多。开发对象中应用程序基础设施以 386 项最多，应用程序功能以 293 项紧随其后](/img/blogs/2026/1224_java-quality-checks/checklist-axes.svg)

在开发对象中，应用程序基础设施的项目比应用程序功能还多，这一点很出乎意料。

不过，即使内容看起来可用，也不可能让人针对每个 PR 都查看全部 453 项。因此，究竟能交给机器到什么程度，就更令人关注了。

## 使用现有工具能检查到什么程度？

453 项中，有 132 项似乎可以通过现有工具检查。虽然约占整体的三成，但并非全都是可以直接使用的工具，很多还需要修改配置或补充规则后才能使用。

- 直接使用
  - 使用 SpotBugs 的规则 [ES_COMPARING_STRINGS_WITH_EQ](https://spotbugs.readthedocs.io/en/latest/bugDescriptions.html#es-comparison-of-string-objects-using-or-es-comparing-strings-with-eq)，找出使用 `==` 比较字符串的代码
- 修改配置
  - 在 OWASP Dependency-Check 的 [`failBuildOnCVSS`](https://dependency-check.github.io/DependencyCheck/dependency-check-maven/configuration.html) 中填写 CVSS（漏洞严重程度评分）的阈值，若存在具有该阈值以上漏洞的依赖库，则使构建失败
- 补充规则
  - 向 ArchUnit [补充规则](https://github.com/TNG/ArchUnit/blob/v1.4.1/docs/userguide/004_What_to_Check.adoc#layer-checks)，检查控制器包是否直接引用了仓库包（层之间依赖关系的方向）

通过补充规则，还可以检查是否遵循系统中确定的规则，从而扩展现有工具的用途。132 项中接近一半属于这种用法。

可以使用现有工具检查的项目，大多是配置检查和静态分析。按检查和测试的类型汇总如下。

| 类型 | 检查内容 | 工具 |
|---|---|---|
| 配置检查 | IaC（定义基础设施的代码）、CI、容器、仓库的配置 | [Conftest](https://www.conftest.dev/)、[Checkov](https://www.checkov.io/5.Policy%20Index/all.html)、[kube-linter](https://github.com/stackrox/kube-linter/blob/main/docs/generated/checks.md)、[hadolint](https://github.com/hadolint/hadolint#rules)、[zizmor](https://docs.zizmor.sh/audits/)、[GitHub 的 rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) |
| 静态分析 | 代码错误、危险写法、编码规范 | [Error Prone](https://errorprone.info/bugpatterns)、[SpotBugs](https://spotbugs.readthedocs.io/en/latest/bugDescriptions.html)、[PMD](https://docs.pmd-code.org/latest/pmd_rules_java.html)、[Checkstyle](https://checkstyle.org/checks.html)、[Semgrep](https://docs.semgrep.dev/writing-rules/rule-syntax)、[ESLint](https://eslint.org/docs/latest/rules/) |
| API 检查 | 代码调用的 API 是否符合规定列表 | [forbiddenapis](https://github.com/policeman-tools/forbidden-apis)、[Nablarch 的禁用 API 检查工具](https://github.com/nablarch/nablarch-unpublished-api-checker) |
| 架构测试 | 模块和层的依赖关系 | [ArchUnit](https://www.archunit.org/userguide/html/000_Index.html) |
| 性能测试 | 响应时间、吞吐量 | [Gatling](https://docs.gatling.io/concepts/assertions/) |
| 兼容性检查 | 对外发布的 Web API 和 DB 模式是否与之前版本兼容 | [oasdiff](https://github.com/oasdiff/oasdiff)、[Squawk](https://squawkhq.com/docs/rules) |
| 迁移测试 | 能否应用 DB 迁移 | [Flyway](https://documentation.red-gate.com/fd/migrate-277578887.html) |
| 复杂度检查 | 代码复杂度 | [PMD](https://docs.pmd-code.org/latest/pmd_rules_java_design.html) |
| DAST（动态应用程序安全测试） | 已运行应用程序的漏洞 | [ZAP](https://www.zaproxy.org/docs/alerts/)、[testssl.sh](https://testssl.sh/doc/testssl.1.html) |
| 无障碍性测试 | 页面无障碍性 | [axe-core](https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md) |
| 变异测试 | 测试能否发现 Bug | [PIT](https://pitest.org/quickstart/maven/) |
| 依赖关系扫描 | 依赖关系中已知的漏洞 | [OWASP Dependency-Check](https://jeremylong.github.io/DependencyCheck/dependency-check-maven/configuration.html) |
| 许可证扫描 | 依赖关系的许可证 | [License Maven Plugin](https://www.mojohaus.org/license-maven-plugin/add-third-party-mojo.html) |
| 未使用依赖关系检查 | 已声明但未使用的依赖关系 | [Maven Dependency Plugin](https://maven.apache.org/plugins/maven-dependency-plugin/analyze-only-mojo.html) |
| 密钥扫描 | 仓库和产物中的密钥 | [Gitleaks](https://github.com/gitleaks/gitleaks) |
| 构建产物检查 | 容器镜像中包含的文件 | [Container Structure Tests](https://github.com/GoogleContainerTools/container-structure-test) |

## 剩余部分自制检查能覆盖到什么程度？

现有工具无法检查的剩余 321 项中，如果通过在框架和通用组件中实现等方式加以设计，287 项似乎可以通过自制方式检查。其中，261 项通过在框架和通用组件中实现，26 项通过 CI 脚本检查。

现有工具无法检查的项目中，很多如果针对每个功能分别实现，那么测试及其评审也会随着功能数量增加。比如以下项目：

- 所有 API 和页面操作都只能由被允许的用户执行
- 跨网络调用必须具有确定的超时时间
- 服务端必须拒绝不符合规定校验规则的输入

因此，不在每个功能中单独实现，而是连同测试一起只在框架和通用组件中实现一次。对于应用程序，只暴露规定可以调用的类和方法作为公开 API。只要将应用程序所使用的 API 与允许使用的 API 列表进行比较，就可以机械地检查其是否仅使用这些公开 API、是否始终经过已实现的机制。本文将此称为使用 API 检查。

![应用程序仅使用公开 API，未被允许的 API 会在使用 API 检查中被拦截的图](/img/blogs/2026/1224_java-quality-checks/framework-and-api-check.svg)

以授权为例，框架会针对所有操作进行判定。允许谁执行哪些操作，通过每个应用程序的权限表进行声明；没有声明的操作则由框架拒绝。声明可以通过与设计文档中的权限表进行比对的 CI 脚本来检查。

虽然先设计和构建框架及通用组件的工作量较大，但这应该只需要做一次。相应地，可以减少各功能的测试和评审，因此规模越大，似乎越能降低人工负担。

Google 也在 2025 年报告称，将危险操作封装在安全构建的 API 内部后，几乎消除了 XSS 和 SQL 注入（[Safe Coding](https://research.google/pubs/safe-coding-rigorous-modular-reasoning-about-software-safety-extended-version/)）。

### 如何让应用程序只使用公开 API？

使用 API 检查可以通过现有工具实现。在 Java 中，可以使用现有工具表中 API 检查项所列举的 [Nablarch](https://nablarch.github.io/docs/LATEST/doc/development_tools/java_static_analysis/index.html#api) 禁用 API 检查工具。需要自行构建的是向应用程序暴露的公开 API，以及在其背后实现的机制。该工具是 SpotBugs 的插件，许可证为 Apache-2.0（[仓库](https://github.com/nablarch/nablarch-unpublished-api-checker)、[使用方法](https://github.com/Fintan-contents/coding-standards/blob/main/java/staticanalysis/unpublished-api/README.md)）。即使在不使用 Nablarch 的项目中，只要自行编写配置文件也可以使用。

允许使用的 API 在配置文件中逐行编写。方法可以指定到参数类型，因此重载的方法也可以逐一允许。例如，可以像下面这样编写。

```text
java.lang.Object
java.lang.String
java.lang.Integer.parseInt(java.lang.String)
java.util.List
java.util.ArrayList.ArrayList()
com.example.app
com.example.common.http.ApiClient
```

使用这份列表时，如果应用程序使用 `java.lang.Thread` 或 `java.sql.DriverManager`，就会被报告。若像 `java.lang` 这样按包整体允许，则 `Thread` 也会被允许，因此应以类或方法为粒度编写。

Claude Code 在一个不使用 Nablarch 的小型项目中进行了验证。使用上述配置文件后的结果如下。

- 若使用 SpotBugs 4.9 及以上版本，可在 Java 21 上运行；若使用 4.9.4 及以上版本，也可在 Java 25 上运行
- 所有未被允许的方法调用都会被报告
- 漏掉了方法引用和构造函数引用（`Math::abs`、`Thread::new`）以及字段读取（`System.out`）

遗漏的部分可以通过 [ArchUnit](https://www.archunit.org/userguide/html/000_Index.html) 补足。通过 ArchUnit 的规则读取同一份配置文件，检查方法引用、构造函数引用和字段读取的目标是否存在于允许列表中。核心部分如下几行。

```java
accesses.addAll(javaClass.getMethodReferencesFromSelf());
accesses.addAll(javaClass.getConstructorReferencesFromSelf());
javaClass.getFieldAccessesFromSelf().stream()
        .filter(access -> access.getAccessType() == AccessType.GET)
        .forEach(accesses::add);
// 将不在允许列表中的目标报告为违规
```

它会报告 `Math::abs`、`Thread::new`、`System.out`，但不会报告已允许的 `String::trim` 和 `Integer::parseInt` 等引用。将禁用 API 检查工具与 ArchUnit 结合起来，就可以利用现有工具轻松构建仅允许使用公开 API 的机制。

[forbiddenapis](https://github.com/policeman-tools/forbidden-apis) 也是检查所使用 API 的工具，但它采用的是列出禁止使用 API 的拒绝列表方式。若要让应用程序只使用公开 API，则列出允许使用 API 的允许列表方式更适合。

## 即便如此还会剩下什么？

最终可能仍需人工查看的有 34 项。它们都属于不理解内容或意图就难以判断的项目。如果按照现有工具、自制检查的顺序对 453 项进行检查，剩余数量会如下减少。

![从检查清单的 453 项中，排除预计可由现有工具检查的 132 项后，在剩余的 321 项中再排除预计可自制检查的 287 项，预计由人工查看剩余 34 项的图](/img/blogs/2026/1224_java-quality-checks/checklist-flow.svg)

剩余的 34 项可分为以下 5 类：

- 内容本身：替代文本是否传达了图像的目的
- 是否符合意图：PR 中的变更是否符合 Issue 中写明的行为
- 业务逻辑：测试用例是否无遗漏地覆盖了计算规则
- 无法仅凭代码形态判定的事项：两个解析器是否将相同的数据解释为相同的值
- 运维决策和仓库外的配置：CI 作业的令牌需要哪些权限

按质量特性和开发对象维度划分后如下。请关注图例中“人工”部分集中在何处。

![按质量特性和开发对象统计 453 项中预计由现有工具、自制检查、人工处理的项目数量的图。人工处理的项目主要集中在无障碍性的 13 项和功能正确性的 10 项，现有工具在基础设施、开发基础设施和运维基础设施中的占比较大](/img/blogs/2026/1224_java-quality-checks/checklist-by-axis.svg)

人工处理项目较多的质量特性，是无障碍性的 13 项和功能正确性的 10 项。

## 总结

针对开头的两个问题，根据本次调查范围可以得出以下结论。

- 应该检查什么
  - 从公开的质量列表制作的 453 项检查清单似乎可用。其中也包含了平时评审中关注的大部分视角
- 机器能检查到什么程度
  - 现有工具似乎可以检查 132 项，通过在框架或通用组件中实现以及 CI 脚本还可以检查 287 项。预计留给人工的有 34 项

令我惊讶的是，通过在框架中实现机制，留给人工的项目似乎可以减少到 34 项。将横跨应用程序的规则尽可能封装在框架和通用组件中，并通过使用 API 检查来确保遵守。我再次认为，这种做法是在保持 AI 智能体开发速度的同时保障质量的一个合适平衡点。

大家是否找到了想在自己工作现场尝试的检查方法呢？
