---
title: >-
  CI/CD Design with GitHub Actions × AWS CodePipeline Considering Security and
  Operational Constraints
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

This is the 14th article in the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

In enterprise system development environments, one important consideration is how to design an application build and deployment platform (CI/CD platform) under strict security and network constraints.

This article assumes such a constrained environment and organizes the concepts, configuration pattern comparisons, and considerations involved in designing a CI/CD platform that combines GitHub Actions with AWS managed services (AWS CodePipeline / AWS CodeBuild / Amazon ECS on Fargate).

The intended audience and scope of this article are as follows.

- **Intended audience**: Those who have a certain level of familiarity with GitHub Actions and AWS CI/CD-related services and are considering how to divide responsibilities for building and deploying container applications
- **Out of scope**: Detailed infrastructure configurations such as VPCs and security groups, individual specifications of AWS services, and implementation of specific IaC templates

## 1. Conclusion

First, here is the conclusion.
When prioritizing least-privilege access and platform standardization while considering security and operational constraints, the following sample configuration is proposed.

[Sample CI/CD Platform Configuration]

![CI/CD configuration](/img/blogs/2026/1214_github-actions-codepipeline/01_構成図_CICD.drawio.png)

The sample configuration has the following three key points.

1. **GitHub Actions is responsible only for starting the pipeline and checking deployment results.** The build and deployment processes themselves are completed within AWS.
2. **The AWS permissions granted to GitHub Actions are minimized.** The IAM role assumed by Actions is granted only permissions to start the pipeline and retrieve its execution status; it is not granted permissions to directly operate ECR or ECS.
3. **Responsibilities for application development and CI/CD platform operations are separated.** Developer-side repositories contain only application source code, the `Dockerfile`, and workflows for starting the pipeline, while build procedures (buildspecs) and pipeline definitions are centrally managed by the operations team.

## 2. Assumptions in This Article

As prerequisites for the sample configuration above, this article assumes the following requirements and security/network constraints.

### 2.1 Assumed Requirements

The CI/CD platform is assumed to meet requirements such as the following.

- Developers only need to push to GitHub, and a push automatically triggers everything from build through deployment
- Common CI/CD platform processes are managed and standardized by the operations team, allowing developers to use the platform without being aware of infrastructure details
- The application must not be stopped during deployment (maintaining availability)
- If deployment fails, the system must automatically return to its previous state, and the failure must be detectable

### 2.2 Assumed Security and Network Constraints

The following conditions are assumed as constraints that are often considered in enterprise environments.

**Examples of assumed constraints**
- AWS operational permissions granted to external services (GitHub Actions) should be kept as small as possible
- There are restrictions on GitHub webhook configuration and the use of Self-hosted Runners
- Access to GitHub repositories is controlled through mechanisms such as IP allow lists
- CodeBuild, which performs the build, cannot connect directly to the Internet, and external communication routes must be controlled

The technical considerations for each are briefly explained below.

- **Restrictions on webhooks and Self-hosted Runner usage**: AWS CodeBuild has a mechanism to run as a GitHub Actions Self-hosted Runner. However, in environments where webhook configuration or Self-hosted Runner operations are restricted, the architecture needs to be centered on GitHub-hosted runners and AWS managed services.
- **Repository IP access controls and runners**: If repository access is restricted by IP address, `checkout` processing from GitHub-hosted runners, whose IP addresses change dynamically, may be affected by those restrictions. On the other hand, processes that do not access repositories directly, such as obtaining OIDC tokens or calling AWS APIs, are considered less likely to be affected.
- **External communication control from private networks**: When running VPC-connected CodeBuild within an AWS account where applications are hosted (the environment containing ECS tasks, load balancers, and so on), a common configuration is to route external communication, such as dependency library downloads, through approved routes like proxy servers or private registries, and to use VPC endpoints for communication with AWS services such as ECR, S3, and CloudWatch Logs.

When designing a CI/CD platform under these requirements and constraints, the biggest consideration is the division of responsibilities: **"How much should be executed on the GitHub side, and where should execution shift to the AWS side?"**
When Self-hosted Runners are difficult to use, the basic approach is to invoke AWS CLI and similar tools from GitHub-hosted runners. However, considering repository IP restrictions and the scope of AWS permissions, careful consideration is needed as to whether even `checkout` and builds should be performed on the GitHub side.

## 3. Decision Criteria and Evaluation for Comparing Configuration Patterns

Based on the prerequisites, let us organize an approach to comparing and selecting configurations.

### 3.1 Three Axes Used for Consideration

Based on the assumed requirements and constraints, the following three axes are defined for comparing configurations.

1. **Where to place the Runner (execution environment)**
   - In environments with restrictions on Self-hosted Runners and closed VPCs, the available options are limited. GitHub-hosted runners have a low operational burden, but processes involving repository access require attention to the impact of IP restrictions.
   - This axis also determines runner management overhead and flexibility in build performance.
2. **Whether GitHub or AWS handles each stage of "build → push to ECR → deploy to ECS"**
   - This axis determines the breadth of AWS permissions granted to GitHub Actions. The more stages handled by GitHub, the broader the IAM permissions that must be granted to Actions.
   - The location where developers check build and deployment logs—GitHub or the AWS console—is also affected by this choice.
3. **Which mechanism satisfies deployment requirements (zero downtime and automatic rollback)**
   - This organizes whether the requirements assumed in Section 2.1—"do not stop the application during deployment" and "automatically restore the previous state on failure"—are controlled by the workflow or delegated to standard AWS functionality.

### 3.2 Comparison of Configuration Patterns

Based on the three axes above, the following table compares three patterns with different divisions of responsibility between GitHub Actions and AWS services.

| Comparison Item | Pattern ①: Completed in Actions | Pattern ②: Build in Actions, Deploy with CodePipeline | Pattern ③: Actions Only Starts and Checks |
| :------------------------------ | :------------------------------------------------------ | :--------------------------------------------------- | :-------------------------------------------------------- |
| Runner (Axis 1) | GitHub-hosted runner | GitHub-hosted runner | GitHub-hosted runner (start/check) and CodeBuild (build) |
| Role of Actions (Axis 2) | Build, push, ECS update | Build, push, create `imagedefinitions.json` | Start the pipeline and check execution results |
| AWS permissions granted to Actions (Axis 2) | Broad permissions such as ECR, ECS, and `iam:PassRole` | Push to ECR and start the pipeline (S3 if needed) | Only pipeline start and status retrieval |
| Where to check build logs (Axis 2) | GitHub interface | GitHub interface | AWS console (can also be output to GitHub with additional measures) |
| ECS deployment and completion wait (Axis 3) | Controlled by Actions steps (`aws ecs update-service`, etc.) | CodePipeline ECS deployment action | Same as Pattern ② |
| Rollback on failure (Axis 3) | ECS deployment circuit breaker | Same as Pattern ① | Same as Pattern ① |
| Build performance tuning | Dependent on GitHub-hosted runners | Same as Pattern ① | Selectable using CodeBuild compute types |

The characteristics of each pattern are described below.

**Pattern ①: Completed in Actions**

- **Process overview**: A GitHub Actions job obtains temporary credentials through OIDC and consistently performs the build, push to ECR, and rolling updates using `aws ecs update-service` and similar commands.
- **Advantages**: No additional pipeline-related resources are required on the AWS side, keeping the configuration simple. Developers can check logs for every stage on GitHub.
- **Disadvantages**: GitHub Actions must be granted ECS update permissions, including `iam:PassRole`. The workflow must also handle waiting for deployment completion and determining success or failure. In addition, because source `checkout` and builds are performed in Actions, there is concern that IP restrictions may have an impact.

**Pattern ②: Build in Actions, Deploy with CodePipeline**

- **Process overview**: GitHub Actions performs the build and push to ECR, then starts CodePipeline through its API. Deployment is handled by CodePipeline's ECS deployment action.
- **Advantages**: ECS update permissions can be confined to the AWS side, specifically the pipeline service role. Build logs can be checked in the GitHub interface.
- **Disadvantages**: Actions requires permissions to push to ECR, and when artifacts are passed through S3, it also requires `s3:PutObject`. Build performance depends on GitHub-hosted runners, and the fact that `checkout` is performed for the build leaves the same concern as Pattern ①.

**Pattern ③: Actions Only Starts and Checks**

- **Process overview**: GitHub Actions focuses solely on starting CodePipeline through its API and checking execution status. CodePipeline retrieves source code through AWS CodeConnections, CodeBuild builds it and pushes the image to ECR, and then it is deployed to ECS.
- **Advantages**: AWS permissions granted to Actions can be minimized to only starting the pipeline and retrieving status. Build performance can be flexibly selected through CodeBuild instance types, and running it within a VPC enables builds in a closed network.
- **Disadvantages**: Because build logs are output on the AWS side, they cannot be checked directly from the GitHub interface by default. Initial CodeConnections setup and maintenance of the CodePipeline / CodeBuild configuration are also required.

Note that Pattern ① does not use CodePipeline, so CodePipeline's ECS deployment action cannot be used. The fundamental difference between the patterns is whether responsibility for executing builds and deployments and determining their success or failure is held by the workflow or placed on the AWS side.

AWS CodeDeploy-based Blue/Green deployments are also a common option for deployment strategies. However, this article assumes standard ECS rolling updates and deployment circuit breakers, considering that Blue/Green deployments tend to make infrastructure configurations heavier, such as requiring two ALB target groups, and that drift prevention is necessary when managing them with IaC.

### 3.3 Reasons for Choosing Pattern ③ and Its Trade-offs

Comparing each pattern against evaluation criteria corresponding to the three axes gives the following results.

| Evaluation Criterion | Corresponding Axis | Pattern ① | Pattern ② | Pattern ③ |
| :---------------------------------------------------------------------------------------------- | :--------- | :-------: | :-------: | :-------: |
| Suitability for constraints (does not use webhooks or Self-hosted Runners and can readily accommodate IP restrictions and closed networks) | Axes 1 and 2 | △ | △ | ○ |
| Runner operational burden (whether self-managed runners are unnecessary) | Axis 1 | ○ | ○ | ○ |
| Permission boundary (small scope of AWS permissions granted to GitHub Actions) | Axis 2 | × | △ | ○ |
| Whether deployment requirements can be met using standard ECS and CodePipeline functionality | Axis 3 | △ | ○ | ○ |

From the perspective of compatibility with constraints, Patterns ① and ② receive a "△" because they perform `checkout` and builds on the Actions side, which tends to leave challenges in addressing IP restrictions and closed-network requirements. Regarding permission boundaries as well, Pattern ① requires broad permissions, while Pattern ② still retains write permissions for ECR and similar services.

Taken together, under strict constraints such as those assumed in this article, **Pattern ③ offers the best balance of least privilege, suitability for constraints, and standardization**.

On the other hand, Pattern ③ also has the following trade-offs and considerations.

**The developer experience is slightly reduced**

Because builds are executed in CodeBuild on the AWS side, detailed build logs cannot be checked directly from the GitHub Actions interface by default. This can be supplemented by, for example, outputting logs to the Actions side or improving links to the AWS console, but it requires more effort than a configuration that is completed entirely on GitHub.

**The management burden on the operations team increases**

While developers can execute everything from build through deployment simply by pushing and can focus more easily on application development, the operations team must continuously maintain the CI/CD platform, including CodePipeline and CodeBuild.

In real-world environments, not every strict constraint will necessarily apply at the same time. Therefore, it is important to select the optimal pattern while balancing security requirements against developer experience and operational costs, including reconsideration of the constraints themselves. Deliberately organizing the design under strict conditions has the advantage of making permission boundaries and network route considerations more visible—issues that can be easy to overlook in environments with looser constraints.

## 4. Overview of the Sample Configuration

From here, the process flow and the points at which each constraint is addressed are briefly organized for the sample configuration based on Pattern ③.

[Reposted: Sample CI/CD Platform Configuration]

![Sample CI/CD configuration](/img/blogs/2026/1214_github-actions-codepipeline/01_構成図_CICD.drawio.png)

### 4.1 Process Flow

Following the numbering in the diagram above, let us review the process flow.

1. **① Trigger**: When a developer pushes to the repository, the workflow starts. GitHub Actions assumes an IAM role through OIDC and starts CodePipeline by specifying the commit SHA.
2. **② Source retrieval**: The Source stage of CodePipeline retrieves the source code for the specified commit through AWS CodeConnections.
3. **③ Build**: CodeBuild, running within the VPC, references the buildspec centrally managed by the operations team—such as definitions on the CodeBuild side, S3, or a separate source artifact—and runs `docker build`. External communication, such as retrieving dependency libraries, passes through approved routes such as proxy servers.
4. **④ Push**: CodeBuild pushes the built container image to Amazon ECR and outputs task definition resources for ECS deployment, such as `imagedefinitions.json`. Communication with AWS services such as ECR uses VPC endpoints.
5. **⑤ Deployment**: The Deploy stage of CodePipeline performs a standard ECS rolling update. If deployment fails due to health check failures or similar issues, the ECS deployment circuit breaker automatically rolls back to the immediately preceding healthy state.

* Although omitted from the diagram above, to allow developers to check success or failure on GitHub, it is advisable to combine this with a mechanism that, after the trigger in ①, polls the status from the GitHub Actions side using the pipeline execution ID and reflects the result in the workflow outcome.

### 4.2 Where the Assumed Requirements and Constraints Are Addressed

The following summarizes which elements of the configuration address the assumed requirements and constraints.

| Assumed Requirement or Constraint | Where It Is Addressed in the Configuration |
| :--------------------------------- | :------------------------------------------------------------------------------------------------------------- |
| Developers only need to push | The workflow starts the pipeline in response to a push (①) and, if needed, returns results to GitHub through polling |
| Standardize the CI/CD platform on the operations side | Pipeline definitions and common buildspecs are managed by the operations team, while application-specific values are passed through environment variables and similar mechanisms (③) |
| Do not stop the application during deployment | ECS rolling updates, with an appropriate minimum healthy percent and maximum percent configuration (⑤) |
| Automatically restore the previous state and make failures visible | Automatic rollback through the ECS deployment circuit breaker (⑤), along with result checking and notification integration on the Actions side |
| Webhooks are difficult to use | Start the pipeline through its API and disable automatic change detection by the CodePipeline Source action (①, ②) |
| Self-hosted Runners are difficult to use | Build in CodeBuild, while GitHub-hosted runners perform only startup and result checking (no `checkout`) (①) |
| The repository has IP access restrictions | Do not perform `checkout` on GitHub-hosted runners; retrieve source code from the AWS side through CodeConnections (②) |
| External communication in a private VPC must be controlled | Run CodeBuild within the VPC; use proxies and similar mechanisms for external communication, and VPC endpoints for communication with AWS services (③, ④) |

> **Note**: CodePipeline Source actions have a setting (`DetectChanges`) that automatically detects repository changes and starts the pipeline. When GitHub Actions is used as the trigger, it is effective to set this to `false` to prevent duplicate starts. When starting the pipeline, specify `GITHUB_SHA` using `--source-revisions` or similar options so that the commit that triggered the workflow matches the commit being built.

## 5. Summary

This article compared and organized CI/CD platform design patterns combining GitHub Actions and AWS CodePipeline, assuming an environment with strict security and network constraints.

In actual environments, there are many cases where Self-hosted Runners and webhooks can be used without restriction. In such cases, viable options include configurations that complete everything from build through deployment on GitHub Actions, configurations that use AWS CodeBuild as a GitHub Actions Self-hosted Runner, or configurations that directly start CodePipeline through change detection in CodeConnections.

There is no single correct answer for CI/CD platform design. However, organizing the decision around axes such as "permission boundaries," "execution environment constraints," and "the balance between developer experience and operational burden" makes it easier to determine an appropriate solution for each situation.

Potential future areas of development include mechanisms for promoting container images across environments spanning multiple AWS accounts, such as development and production, as well as standardization using reusable GitHub Actions workflows.

I hope this article serves as a useful reference when considering CI/CD platform architecture that combines GitHub and AWS.
Thank you for reading.
