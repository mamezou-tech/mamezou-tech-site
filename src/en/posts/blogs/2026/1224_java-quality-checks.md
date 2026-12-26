---
title: >-
  How Far Can Quality Be Automatically Checked in Java Web Application
  Development?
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

Hello, I’m Ito from the Digital Architecture Division.

Recently, I used a tool called [AI-DLC](https://github.com/awslabs/aidlc-workflows) (a set of rules published by AWS for having AI agents carry out development procedures) to add a feature to an existing application whose internals I knew nothing about. The feature uploads Excel files and registers line items. It was completed from the frontend through the backend in about three hours, and I was amazed!

However, I cannot judge whether the result is of good quality. If people read all the code, the speed of creating it in three hours is wasted. So I investigated what should be checked and how much of it can be checked by machines.

- [What should we check?](#what-should-we-check)
- [How much can existing tools check?](#how-much-can-existing-tools-check)
- [How much of the rest can we check ourselves?](#how-much-of-the-rest-can-we-check-ourselves)
- [What still remains?](#what-still-remains)

The checklist is focused on the quality of applications developed on GitHub.

Based on information as of November 22, 2026, the AI agent Claude Code investigated and tried these out. Another AI agent searched for errors, and I also reviewed them briefly. Please verify them in your own environment before adopting them.

## What should we check?

I created a checklist based on publicly available lists of quality criteria. This is because listing items merely as we think of them ourselves can result in omissions and bias.

| Reference list | Content | Number of referenced checklist items |
|---|---|---|
| [OWASP ASVS 5.0](https://github.com/OWASP/ASVS/tree/v5.0.0) | Application security | 223 |
| ISO/IEC 25010:2023 | Quality framework | 77 |
| [CWE](https://cwe.mitre.org/) | Security weaknesses | 61 |
| [WCAG 2.2](https://www.w3.org/TR/WCAG22/) | Accessibility | 54 |
| [非機能要求グレード2018](https://www.ipa.go.jp/archive/digital/iot-en-ci/jyouryuu/hikinou/ent03-b.html) | Performance, availability, operations | 42 |
| [OWASP Top 10:2025](https://top10.owasp.org/2025/) | Security risks | 31 |
| [OpenSSF Scorecard](https://github.com/ossf/scorecard/blob/main/docs/checks.md) | Supply chain | 17 |
| [Orthogonal Defect Classification](https://doi.org/10.1109/32.177364) | Types of defects | 14 |
| [The Twelve-Factor App](https://12factor.net/) | Configuration, logs, termination | 9 |
| [NIST SSDF 1.1](https://csrc.nist.gov/pubs/sp/800/218/final) | Secure development practices | 3 |
| [SLSA v1.2](https://slsa.dev/spec/v1.2/) | Build and source provenance | 3 |

When divided into units that can be passed or failed in a single check, there were 453 checklist items. Since a single item may refer to multiple lists, this does not match the sum of the counts in the table. The checklist is available at [checklist.csv](/img/blogs/2026/1224_java-quality-checks/checklist.csv). For each item, it includes the quality characteristic, conditions for applicability, development target, checking method (existing tool, custom implementation, or human), how to perform the check (rules for existing tools or how to create custom checks), and sources.

What impression did you get when you actually looked through it? For example, it contains items like the following:

- Code must not call APIs deprecated by the language or libraries.
- Deployment artifacts must not include version-control information such as `.git`.
- Important predetermined operations (such as changes to authentication-related attributes or money transfers) must not be executed unless the user passes reauthentication using the method determined immediately beforehand.
- Code that acquires multiple locks must always acquire them in the same predetermined order.

The first two are basic items, while the latter two could cause major problems if missed. At first, I was overwhelmed by the number of 453 items. However, I felt it would be useful because it includes almost all the perspectives I normally consider during reviews.

To get an overall picture, I aggregated the items along two axes: quality characteristics and development targets. Development targets represent where the relevant item is implemented, and there are the following five:

- Application functionality: Code for individual features
- Application platform: Frameworks and common components
- Infrastructure: Definitions for servers and containers
- Development platform: CI and repositories
- Operations platform: Monitoring and log storage destinations

The results are as follows.

![A chart counting 453 items by quality characteristic and development target. Security is the largest quality characteristic with 261 items. For development targets, the application platform is the largest with 386 items, followed by application functionality with 293 items.](/img/blogs/2026/1224_java-quality-checks/checklist-axes.svg)

I was surprised that there were more items for the application platform than for application functionality.

Even if the contents seem useful, it is impossible for people to review all 453 items for every PR. This makes me even more curious about how much can be delegated to machines.

## How much can existing tools check?

Of the 453 items, 132 appear to be checkable using existing tools. This is about 30% of the total, but many are not tools that can simply be used as-is; they require changing configurations or adding rules.

- Use as-is
  - Use SpotBugs rule [ES_COMPARING_STRINGS_WITH_EQ](https://spotbugs.readthedocs.io/en/latest/bugDescriptions.html#es-comparison-of-string-objects-using-or-es-comparing-strings-with-eq) to find code that compares strings using `==`.
- Change configuration
  - Specify a CVSS (vulnerability severity score) threshold in OWASP Dependency-Check's [`failBuildOnCVSS`](https://dependency-check.github.io/DependencyCheck/dependency-check-maven/configuration.html), and fail the build if a dependent library has a vulnerability at or above that threshold.
- Add rules
  - [Add rules](https://github.com/TNG/ArchUnit/blob/v1.4.1/docs/userguide/004_What_to_Check.adoc#layer-checks) to ArchUnit to check whether controller packages directly reference repository packages (the direction of dependencies between layers).

Adding rules also makes it possible to check compliance with rules defined for a system, expanding the use cases for existing tools. Nearly half of the 132 items use tools in this way.

Most items that can be checked with existing tools are configuration checks and static analysis. Grouped by type of check and test, they are as follows.

| Type | What it checks | Tools |
|---|---|---|
| Configuration checks | IaC (code that defines infrastructure), CI, containers, and repository configuration | [Conftest](https://www.conftest.dev/), [Checkov](https://www.checkov.io/5.Policy%20Index/all.html), [kube-linter](https://github.com/stackrox/kube-linter/blob/main/docs/generated/checks.md), [hadolint](https://github.com/hadolint/hadolint#rules), [zizmor](https://docs.zizmor.sh/audits/), [GitHub rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) |
| Static analysis | Code errors, unsafe coding patterns, coding conventions | [Error Prone](https://errorprone.info/bugpatterns), [SpotBugs](https://spotbugs.readthedocs.io/en/latest/bugDescriptions.html), [PMD](https://docs.pmd-code.org/latest/pmd_rules_java.html), [Checkstyle](https://checkstyle.org/checks.html), [Semgrep](https://docs.semgrep.dev/writing-rules/rule-syntax), [ESLint](https://eslint.org/docs/latest/rules/) |
| API checks | Whether APIs called by code conform to a predetermined list | [forbiddenapis](https://github.com/policeman-tools/forbidden-apis), [Nablarch's forbidden API usage checker](https://github.com/nablarch/nablarch-unpublished-api-checker) |
| Architecture tests | Dependencies between modules and layers | [ArchUnit](https://www.archunit.org/userguide/html/000_Index.html) |
| Performance tests | Response time and throughput | [Gatling](https://docs.gatling.io/concepts/assertions/) |
| Compatibility checks | Whether public Web API and DB schemas are compatible with the previous version | [oasdiff](https://github.com/oasdiff/oasdiff), [Squawk](https://squawkhq.com/docs/rules) |
| Migration tests | Whether DB migrations can be applied | [Flyway](https://documentation.red-gate.com/fd/migrate-277578887.html) |
| Complexity checks | Code complexity | [PMD](https://docs.pmd-code.org/latest/pmd_rules_java_design.html) |
| DAST (Dynamic Application Security Testing) | Vulnerabilities in running applications | [ZAP](https://www.zaproxy.org/docs/alerts/), [testssl.sh](https://testssl.sh/doc/testssl.1.html) |
| Accessibility tests | Accessibility of screens | [axe-core](https://github.com/dequelabs/axe-core/blob/develop/doc/rule-descriptions.md) |
| Mutation tests | Whether tests can find bugs | [PIT](https://pitest.org/quickstart/maven/) |
| Dependency scanning | Known vulnerabilities in dependencies | [OWASP Dependency-Check](https://jeremylong.github.io/DependencyCheck/dependency-check-maven/configuration.html) |
| License scanning | Licenses of dependencies | [License Maven Plugin](https://www.mojohaus.org/license-maven-plugin/add-third-party-mojo.html) |
| Unused dependency checks | Dependencies that are declared but unused | [Maven Dependency Plugin](https://maven.apache.org/plugins/maven-dependency-plugin/analyze-only-mojo.html) |
| Secret scanning | Secrets in repositories and artifacts | [Gitleaks](https://github.com/gitleaks/gitleaks) |
| Build artifact checks | Files included in container images | [Container Structure Tests](https://github.com/GoogleContainerTools/container-structure-test) |

## How much of the rest can we check ourselves?

Of the remaining 321 items that cannot be checked with existing tools, 287 appear to be checkable through custom implementation, such as building them into frameworks and common components. Of these, 261 can be built into frameworks and common components, while 26 can be checked using CI scripts.

Many items that cannot be checked with existing tools would increase both testing and review by the number of features if they were built into each feature individually. For example:

- Every API and screen operation can be executed only by authorized users.
- Calls over a network have a predetermined timeout.
- Inputs that violate predetermined validation rules are rejected on the server side.

Therefore, instead of having each feature implement these requirements, we build them into frameworks and common components once, together with their tests. Only the classes and methods approved for use are exposed to applications as public APIs. Whether applications use only those public APIs and always pass through the implemented mechanisms can be mechanically checked against the list of APIs they are allowed to use. In this article, I call this an *API usage check*.

![A diagram in which applications use only public APIs, while unapproved APIs are blocked by API usage checks.](/img/blogs/2026/1224_java-quality-checks/framework-and-api-check.svg)

For authorization, the framework determines access for every operation. Which operations are allowed for whom is declared in a permissions table for each application, and the framework rejects operations that have no declaration. The declarations can be checked using a CI script that compares them with the permissions table in the design documents.

Although designing and building frameworks and common components first requires substantial effort, it should only need to be done once. In return, tests and reviews for individual features can be reduced, so the larger the system, the more this approach appears to reduce the workload on people.

Google also reported in 2025 that it almost eliminated XSS and SQL injection by encapsulating dangerous operations within safely designed APIs ([Safe Coding](https://research.google/pubs/safe-coding-rigorous-modular-reasoning-about-software-safety-extended-version/)).

### How can we make applications use only public APIs?

API usage checks could be performed with existing tools. For Java, you can use Nablarch's [forbidden API usage checker](https://nablarch.github.io/docs/LATEST/doc/development_tools/java_static_analysis/index.html#api), listed under API checks in the existing tools table. What must be custom-built are the public APIs exposed to applications and the mechanisms implemented behind them. This tool is a SpotBugs plugin and is licensed under Apache-2.0 ([repository](https://github.com/nablarch/nablarch-unpublished-api-checker), [usage instructions](https://github.com/Fintan-contents/coding-standards/blob/main/java/staticanalysis/unpublished-api/README.md)). It can also be used by projects that do not use Nablarch if you write the configuration file yourself.

Allowed APIs are written one per line in the configuration file. Methods can be specified down to the argument types, so overloaded methods can be allowed individually. For example:

```text
java.lang.Object
java.lang.String
java.lang.Integer.parseInt(java.lang.String)
java.util.List
java.util.ArrayList.ArrayList()
com.example.app
com.example.common.http.ApiClient
```

With this list, the application will report the use of `java.lang.Thread` or `java.sql.DriverManager`. If you allow an entire package such as `java.lang`, you will also allow `Thread`, so entries should be specified at the class or method level.

Claude Code tested this in a small project that does not use Nablarch. The results using a configuration file like the one above were as follows:

- It worked with Java 21 using SpotBugs 4.9 or later, and with Java 25 using SpotBugs 4.9.4 or later.
- It reported all calls to methods that were not allowed.
- It missed method references and constructor references (`Math::abs`, `Thread::new`), as well as field reads (`System.out`).

The missed cases could be supplemented with [ArchUnit](https://www.archunit.org/userguide/html/000_Index.html). An ArchUnit rule reads the same configuration file and checks whether the targets of method references, constructor references, and field reads are in the allowlist. The key part is the following few lines:

```java
accesses.addAll(javaClass.getMethodReferencesFromSelf());
accesses.addAll(javaClass.getConstructorReferencesFromSelf());
javaClass.getFieldAccessesFromSelf().stream()
        .filter(access -> access.getAccessType() == AccessType.GET)
        .forEach(accesses::add);
// Report targets not in the allowlist as violations
```

It reported `Math::abs`, `Thread::new`, and `System.out`, while it did not report allowed references such as `String::trim` and `Integer::parseInt`. By combining the forbidden API usage checker with ArchUnit, you can easily create a mechanism using existing tools to make applications use only public APIs.

[forbiddenapis](https://github.com/policeman-tools/forbidden-apis) is also a tool that examines APIs in use, but it uses a denylist approach that lists APIs that must not be used. To make applications use only public APIs, an allowlist approach that lists APIs that may be used is more suitable.

## What still remains?

The final 34 items will likely need to be reviewed by people. All of them are difficult to judge without someone who understands their content and intent. When the 453 items are checked first with existing tools and then with custom implementations, the number remaining decreases as follows.

![A diagram showing that, of 321 items remaining after subtracting 132 of the 453 checklist items that appear checkable with existing tools, people are expected to review the 34 remaining after subtracting 287 that appear checkable through custom implementation.](/img/blogs/2026/1224_java-quality-checks/checklist-flow.svg)

The remaining 34 items fall into the following five categories:

- Content itself: Whether alternative text conveys the purpose of an image.
- Consistency with intent: Whether changes in a PR behave as described in the Issue.
- Business logic: Whether test cases comprehensively cover calculation rules.
- Items that cannot be determined from code structure alone: Whether two parsers interpret the same data as the same value.
- Operational decisions and settings outside the repository: What permissions are required for a CI job token.

When categorized along the axes of quality characteristics and development targets, the result is as follows. Look at where the “Human” portion in the legend is concentrated.

![A chart counting the expected distribution of 453 items among existing tools, custom checks, and people by quality characteristic and development target. Human review is especially common for the 13 accessibility items and 10 functional correctness items, while existing tools account for a large proportion of infrastructure, development platform, and operations platform items.](/img/blogs/2026/1224_java-quality-checks/checklist-by-axis.svg)

The quality characteristics with many items remaining for people are accessibility, with 13 items, and functional correctness, with 10 items.

## Summary

Based on the scope of this investigation, the answers to the two questions at the beginning are as follows:

- What should we check?
  - The 453-item checklist created from publicly available quality lists appears useful. It includes almost all the perspectives that are normally considered in reviews.
- How much can be checked by machines?
  - Existing tools appear able to check 132 items, while frameworks, common components, and CI scripts can check 287 items. An estimated 34 items remain for people.

I was surprised that building requirements into frameworks could reduce the items left for people to just 34. Encapsulate rules that span the application in frameworks and common components as much as possible, and enforce them through API usage checks. Once again, I believe this approach is the right balance for maintaining quality while taking advantage of the speed of AI agents.

Did you find any checking methods you would like to try in your own workplace?
