---
title: 考虑安全与运维约束的 GitHub Actions × AWS CodePipeline CI/CD 设计
author: hirokazu-niwa
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
image: true
date: 2026-12-14T00:00:00.000Z
tags:
  - codepipeline
  - CodeBuild
  - ECS
  - GitHub
  - AWS
  - advent2026
translate: true

---

这是 [is Developer Site Advent Calendar 2026](/events/advent-calendar/2026/) 第 14 天的文章。

## 前言

在企业系统的开发环境中，在安全和网络约束严格的情况下，“应如何设计应用程序的构建与部署基础设施（CI/CD 基础设施）”可以说是一个重要的讨论点。

本文假设存在此类约束的环境，整理了在结合 GitHub Actions 与 AWS 托管服务（AWS CodePipeline / AWS CodeBuild / Amazon ECS on Fargate）设计 CI/CD 基础设施时的思路、架构模式的比较以及需要考虑的要点。

本文预期的目标读者和范围如下。

- **目标读者**：对 GitHub Actions 和 AWS 的 CI/CD 相关服务有一定了解，并正在考虑容器应用程序构建与部署中职责分工的人员
- **不涉及的内容**：VPC、安全组等详细基础设施配置、各类 AWS 服务的单独规格，以及具体 IaC 模板的实现等

## 1. 结论

首先给出结论。
在考虑安全和运维约束的前提下，若重视权限最小化和基础设施标准化，本文将示例架构设计如下。

【CI/CD 基础设施示例架构】

![CI/CD 架构](/img/blogs/2026/1214_github-actions-codepipeline/01_構成図_CICD.drawio.png)

该示例架构有以下 3 个要点。

1. **GitHub Actions 仅负责启动流水线和确认部署结果。** 构建和部署处理本身均在 AWS 内部完成。
2. **最小化授予 GitHub Actions 的 AWS 权限。** 授予 Actions 所承担 IAM 角色的权限仅包括启动流水线和获取执行状态，不授予直接操作 ECR 或 ECS 的权限。
3. **分离应用程序开发与 CI/CD 基础设施运维的职责。** 开发者侧仓库中仅放置应用程序源代码、`Dockerfile` 和用于启动流水线的 workflow；构建步骤（buildspec）和流水线定义则由运维人员统一管理。

## 2. 本文假设的前提条件

作为得出上述示例架构的前提，本文假设具备如下需求以及安全和网络方面的约束。

### 2.1 假设的需求

假设 CI/CD 基础设施需要满足以下需求。

- 开发者只需向 GitHub push，即可由 push 触发从构建到部署的自动执行
- CI/CD 基础设施的通用处理由运维人员管理和标准化，使开发者无需关注基础设施细节即可使用
- 部署过程中不停止应用程序（保持可用性）
- 部署失败时自动恢复到原有状态，并能够检测到失败

### 2.2 假设的安全和网络约束

作为企业环境中经常需要考虑的约束，本文假设存在如下条件。

**假设的约束示例**
- 希望尽可能缩小授予外部服务（GitHub Actions）的 AWS 操作权限
- 对 GitHub Webhook 配置及 Self-hosted Runner 的使用存在限制
- 对 GitHub 仓库访问施加了 IP 允许列表等控制
- 执行构建的 CodeBuild 无法直接连接互联网，需要控制外部通信路径

下面简要补充各项技术考量要点。

- **Webhook 与 Self-hosted Runner 的使用限制**：AWS CodeBuild 提供了作为 GitHub Actions Self-hosted Runner 运行的机制，但在限制 Webhook 配置或 Self-hosted Runner 运维的环境中，需要以 GitHub 托管 Runner 和 AWS 托管服务为中心构建架构。
- **仓库 IP 访问控制与 Runner**：当通过 IP 限制对仓库的访问时，来自 IP 地址动态变化的 GitHub 托管 Runner 的 `checkout` 处理可能会受到约束影响。另一方面，不涉及仓库访问的处理（例如获取 OIDC 令牌和调用 AWS API）则较少受到此影响。
- **来自封闭网络的外部通信控制**：在运行应用程序的 AWS 账户（部署 ECS 任务、负载均衡器等的环境）中运行连接至 VPC 的 CodeBuild 时，通常会让依赖库获取等对外通信经由代理服务器或私有仓库，并使用 VPC 终端节点连接 AWS 服务（ECR、S3、CloudWatch Logs 等）。

在这些需求和约束条件下设计 CI/CD 基础设施时，最大的关键点在于 **“哪些处理在 GitHub 侧执行，以及从哪里开始在 AWS 侧执行”** 的职责划分。
在难以使用 Self-hosted Runner 的情况下，基本方法是从 GitHub 托管 Runner 调用 AWS CLI 等工具；但考虑到仓库 IP 限制和 AWS 权限范围，是否应将 `checkout` 乃至构建也放在 GitHub 侧执行，需要谨慎评估。

## 3. 用于比较架构模式的判断维度与评估

基于前提条件，下面梳理如何比较和选择架构的思路。

### 3.1 用于评估的 3 个维度

根据假设的需求和约束，设定以下 3 个维度用于比较架构。

1. **Runner（执行环境）部署在哪里**
   - 在 Self-hosted Runner 受限且 VPC 也处于封闭状态的环境中，可选方案会受到限制。GitHub 托管 Runner 的运维负担较低，但对于涉及仓库访问的处理，需要注意 IP 限制的影响。
   - Runner 的管理负担和构建性能的灵活性也由这一维度决定。
2. **“构建 → 推送至 ECR → 部署至 ECS”的各阶段由 GitHub 还是 AWS 承担**
   - GitHub Actions 所需 AWS 权限的范围由这一维度决定。GitHub 侧承担的步骤越多，授予 Actions 的 IAM 权限就越广。
   - 开发者查看构建和部署日志的位置（GitHub 上还是 AWS 控制台上）也会受到这一选择影响。
3. **通过何种机制满足部署需求（不中断服务、自动回滚）**
   - 梳理是由 workflow 侧控制 2.1 中假设的“不在部署中停止应用程序”“失败时自动恢复”，还是委托给 AWS 侧的标准功能。

### 3.2 架构模式比较

基于上述 3 个维度，比较 GitHub Actions 和 AWS 服务职责分工不同的 3 种模式。

| 比较项目                        | 模式①：由 Actions 完成                               | 模式②：Actions 构建，CodePipeline 部署 | 模式③：Actions 仅负责启动和确认                       |
| :------------------------------ | :--------------------------------------------------- | :------------------------------------- | :---------------------------------------------------- |
| Runner（维度 1）                | GitHub 托管 Runner                                   | GitHub 托管 Runner                     | GitHub 托管 Runner（启动、确认）与 CodeBuild（构建） |
| Actions 的职责（维度 2）        | 构建、push、更新 ECS                                 | 构建、push、创建 `imagedefinitions.json` | 启动流水线并确认执行结果                              |
| 授予 Actions 的 AWS 权限（维度 2） | ECR、ECS、`iam:PassRole` 等广泛权限                  | 推送至 ECR 和启动流水线（必要时还包括 S3） | 仅启动流水线和获取状态                                |
| 构建日志的查看位置（维度 2）    | GitHub 页面                                          | GitHub 页面                            | AWS 控制台（通过一些方式也可输出到 GitHub 侧）        |
| ECS 部署与等待完成（维度 3）    | 通过 Actions 步骤控制（`aws ecs update-service` 等） | CodePipeline 的 ECS 部署操作           | 与模式②相同                                           |
| 失败时的回滚（维度 3）          | ECS 部署断路器                                       | 与模式①相同                           | 与模式①相同                                           |
| 构建性能调整                    | 依赖 GitHub 托管 Runner                              | 与模式①相同                           | 可通过 CodeBuild 的计算类型进行选择                   |

下面补充各模式的特点。

**模式①：由 Actions 完成**

- **处理概述**：在 GitHub Actions 的 job 中通过 OIDC 获取临时凭证，持续执行构建、推送至 ECR，以及通过 `aws ecs update-service` 等方式进行滚动更新。
- **优点**：AWS 侧无需额外的流水线相关资源，架构简单。开发者可以在 GitHub 上确认所有步骤的日志。
- **缺点**：需要将包括 `iam:PassRole` 在内的 ECS 更新权限授予 GitHub Actions。等待部署完成及判定成败的逻辑也需要由 workflow 侧承担。此外，由于在 Actions 中执行源代码 `checkout` 和构建，可能受到 IP 限制的影响。

**模式②：Actions 构建，CodePipeline 部署**

- **处理概述**：在 GitHub Actions 中执行构建和推送至 ECR，并通过 API 启动 CodePipeline。部署由 CodePipeline 的 ECS 部署操作负责。
- **优点**：可将 ECS 的更新权限限制在 AWS 侧（流水线服务角色）中。构建日志可在 GitHub 页面上确认。
- **缺点**：Actions 需要具备推送至 ECR 的权限（若通过 S3 传递制品，还需要 `s3:PutObject`）。构建性能依赖 GitHub 托管 Runner，并且为了构建而执行 `checkout` 这一点也与模式①一样存在隐患。

**模式③：Actions 仅负责启动和确认**

- **处理概述**：GitHub Actions 仅通过 API 启动 CodePipeline 并确认执行状态。CodePipeline 通过 AWS CodeConnections 获取源代码，在 CodeBuild 中执行构建和推送至 ECR，并部署至 ECS。
- **优点**：可将授予 Actions 的 AWS 权限最小化（仅限启动和获取状态）。构建性能可以通过 CodeBuild 的实例类型灵活选择，并且通过在 VPC 内运行，可在封闭网络内进行构建。
- **缺点**：由于构建日志输出在 AWS 侧，默认无法从 GitHub 页面直接确认。此外，还需要预先配置 CodeConnections，并维护 CodePipeline / CodeBuild 的配置。

需要注意的是，模式①不使用 CodePipeline，因此无法使用 CodePipeline 的 ECS 部署操作。各模式的本质区别在于，**是由 workflow 侧承担构建和部署的执行、成败判定职责，还是将其交由 AWS 侧承担**。

此外，作为部署方式，使用 AWS CodeDeploy 的 Blue/Green 部署也是常见选择；但考虑到需要两个 ALB 目标组等因素导致基础设施架构容易变重，以及在 IaC 管理时需要应对漂移的问题，本文以前提为 ECS 标准滚动更新和部署断路器。

### 3.3 选择模式③的理由与权衡

按照对应 3 个维度的评估标准比较各模式，结果如下。

| 评估标准                                                                                      | 对应维度 | 模式① | 模式② | 模式③ |
| :-------------------------------------------------------------------------------------------- | :------- | :---: | :---: | :---: |
| 对约束的适应性（不使用 Webhook、Self-hosted Runner，且是否易于应对 IP 限制和封闭网络）        | 维度 1、维度 2 |   △   |   △   |   ○   |
| Runner 的运维负担（是否无需管理自建 Runner）                                                  | 维度 1   |   ○   |   ○   |   ○   |
| 权限边界（授予 GitHub Actions 的 AWS 权限是否足够小）                                         | 维度 2   |   ×   |   △   |   ○   |
| 是否能够通过 ECS、CodePipeline 的标准功能满足部署需求                                        | 维度 3   |   △   |   ○   |   ○   |

从对约束的适应性来看，模式①和模式②由于在 Actions 侧执行 `checkout` 和构建，对于应对 IP 限制和封闭网络需求仍较容易存在问题，因此为“△”。从权限边界来看，模式①需要较广的权限，模式②也仍保留了对 ECR 等服务的写入权限。

综合这些因素，在本文假设的严格约束条件下，**模式③是权限最小化、约束适应性和标准化之间平衡最佳的架构**。

另一方面，模式③也存在以下权衡（注意事项）。

**开发者体验会略有下降**

由于构建在 AWS 侧的 CodeBuild 中执行，默认无法从 GitHub Actions 页面直接确认详细构建日志。虽然可通过将日志输出到 Actions 侧，或优化前往 AWS 控制台的访问路径等方式弥补，但相比完全在 GitHub 上完成的架构，仍会增加一些操作成本。

**运维人员的管理负担增加**

开发者只需 push 即可执行从构建到部署的流程，从而能够更专注于应用程序开发；但另一方面，运维人员需要持续维护 CodePipeline、CodeBuild 等 CI/CD 基础设施。

在实际项目中，并非所有严格约束都会同时出现。因此，重要的是在安全要求、开发者体验与运维成本之间取得平衡，并且将重新审视约束本身也纳入考量，从而选择最优模式。刻意在严格条件下梳理设计，还具有一个优点：在约束较宽松的环境中不易注意到的权限边界和网络路径问题会变得更加清晰。

## 4. 示例架构概述

下面将以模式③为基础，对示例架构的处理流程以及各项约束的覆盖位置进行简要梳理。

【再次列出：CI/CD 基础设施示例架构】

![CI/CD 示例架构](/img/blogs/2026/1214_github-actions-codepipeline/01_構成図_CICD.drawio.png)

### 4.1 处理流程

根据上图中的编号确认处理流程。

1. **①触发**：开发者向仓库 push 后，workflow 被启动。GitHub Actions 通过 OIDC 承担 IAM 角色，并指定提交 SHA 启动 CodePipeline。
2. **②获取源代码**：CodePipeline 的 Source 阶段通过 AWS CodeConnections 获取指定提交的源代码。
3. **③构建**：在 VPC 内运行的 CodeBuild 参照由运维人员统一管理的 buildspec（CodeBuild 侧定义、S3 或其他源制品等），执行 `docker build`。获取依赖库等对外通信将经由代理服务器等被允许的路径进行。
4. **④Push**：CodeBuild 将构建出的容器镜像 push 至 Amazon ECR，并输出用于 ECS 部署的任务定义资源（`imagedefinitions.json` 等）。与 ECR 等 AWS 服务的通信使用 VPC 终端节点。
5. **⑤部署**：CodePipeline 的 Deploy 阶段执行 ECS 的标准滚动更新。若因健康检查失败等原因导致部署失败，ECS 的部署断路器将自动回滚到紧邻此前的正常状态。

※ 虽然上图中省略了这一部分，但为了让开发者能够在 GitHub 上确认成败，建议在①启动后结合以下机制：GitHub Actions 侧使用流水线执行 ID 轮询状态，并将结果反映为 workflow 的成功或失败。

### 4.2 在何处覆盖假设的需求与约束

下面汇总假设的需求和约束分别由架构中的哪些要素覆盖。

| 假设的需求与约束                 | 在架构中的覆盖位置                                                                                             |
| :------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| 开发者只需 push                  | workflow 以 push 为契机启动流水线（①），并在必要时通过轮询将结果返回 GitHub                                    |
| 由运维人员标准化 CI/CD 基础设施  | 由运维人员管理流水线定义和通用 buildspec，应用程序特定值通过环境变量等传递（③）                               |
| 部署期间不停止应用程序           | ECS 滚动更新（适当设置最小健康任务比例和最大运行比例）（⑤）                                                    |
| 失败时自动恢复并可感知           | ECS 部署断路器的自动回滚（⑤），以及 Actions 侧的结果确认和通知联动                                             |
| 难以使用 Webhook                 | 通过 API 启动流水线，并禁用 CodePipeline Source 操作的自动变更检测（①、②）                                    |
| 难以使用 Self-hosted Runner      | 构建由 CodeBuild 执行，GitHub 托管 Runner 仅负责启动和确认结果（不执行 `checkout`）（①）                       |
| 仓库存在 IP 访问限制             | 不在 GitHub 托管 Runner 中执行 `checkout`，而是通过 CodeConnections 从 AWS 侧获取源代码（②）                   |
| 希望在封闭 VPC 中控制外部通信    | 在 VPC 内运行 CodeBuild，对外通信使用代理等方式，访问 AWS 服务则使用 VPC 终端节点（③、④）                      |

> **补充**：CodePipeline 的 Source 操作中存在自动检测仓库变更并启动流水线的设置（`DetectChanges`）。如果以 GitHub Actions 作为启动触发器，为防止重复启动，建议将其设为 `false`；启动时通过 `--source-revisions` 等指定 `GITHUB_SHA`，从而确保启动来源的 workflow 与构建目标提交一致。

## 5. 总结

本文假设安全和网络约束严格的环境，对结合 GitHub Actions 与 AWS CodePipeline 的 CI/CD 基础设施设计模式进行了比较和梳理。

在实际环境中，许多情况下可以不受限制地使用 Self-hosted Runner 和 Webhook。此时，完全在 GitHub Actions 上完成从构建到部署的架构、将 AWS CodeBuild 作为 GitHub Actions 的 Self-hosted Runner 使用的架构，或者通过 CodeConnections 的变更检测直接启动 CodePipeline 的架构等，也都是有力的选择。

CI/CD 基础设施设计并不存在唯一正确答案，但通过“权限边界”“执行环境的约束”“开发者体验与运维负担的平衡”等维度进行梳理，可以更容易判断适合当前情况的方案。

此外，作为未来可进一步发展的主题，还可以考虑跨越开发、生产等多个 AWS 账户的容器镜像晋级机制，以及利用 GitHub Actions 可复用工作流实现标准化等。

希望本文能够在您考虑结合 GitHub 和 AWS 的 CI/CD 基础设施架构时提供参考。
感谢您的阅读。
