---
title: >-
  Improving Security Operations with OpenSSF Scorecard: How to Read Scores and
  Practical Examples
author: masato-ubata
date: 2026-12-08T00:00:00.000Z
tags:
  - advent2026
  - Security
  - openssf
  - GitHub
  - oss
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

This is the eighth article in the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

When you publish OSS, not only the source code but also development and operational processes such as change reviews, dependency management, and vulnerability reporting procedures become visible to users.  
Using OSS as the subject, this article introduces how to use OpenSSF Scorecard to improve security operations, along with how to interpret scores and practical examples.  

This article uses Scorecard v5.6.0.

**Scope and results of this assessment**
* [Tool used for assessment (matrix-renderer)](https://github.com/ubata-mamezou/matrix-renderer) (OSS that generates matrix images from YAML)
* [npm](https://www.npmjs.com/package/matrix-renderer)
* [Score measurement results](https://scorecard.dev/viewer/?uri=github.com/ubata-mamezou/matrix-renderer)
* [Score measurement history](https://ubata-mamezou.github.io/matrix-renderer/scorecard/)

## What Is OpenSSF Scorecard?

OpenSSF is an organization that promotes improved OSS security.  
Scorecard is one of its projects. It examines repository settings and development/operational processes from multiple perspectives and evaluates security efforts.  

Scorecard examines project development and operational processes, including branch protection, reviews, dependency pinning, and security policies.  
It is not a replacement for vulnerability scanning or testing, but something to use alongside them as needed.

Each check is based on automatically detected heuristics and may produce false positives or miss detections. Do not determine security solely based on scores; review the reasons for the assessment and the actual operations. The check contents and score calculation methods also change depending on the version.  

## Differences from Similar Tools

| Mechanism | What It Mainly Checks | Difference from Scorecard |
|---|---|---|
| OpenSSF Scorecard | Repository settings, development/operational processes | Evaluates a project's security efforts across multiple items |
| Code analysis such as CodeQL | Patterns in source code that can lead to vulnerabilities | Analyzes the code itself and does not evaluate review or branch protection operations |
| Dependency scanning | Vulnerabilities and update status of dependent packages | Examines package-level risks and differs from an operational assessment of the overall repository |

These tools are not competitors; they complement each other because they examine different targets.  
Even if the Scorecard score is high, it does not prove that the source code and dependencies contain no vulnerabilities.  

## Flow from Application to Improvement

1. Select the target repository  
2. Measure the Scorecard score  
   Measure and upload the score with GitHub Actions.

   :::info  
   You can also measure scores using the Scorecard CLI, but the [official README prerequisites](https://github.com/ossf/scorecard/blob/v5.6.0/README.md#prerequisites) indicate that issues may occur on Windows.  
   Consider using GitHub Actions in Windows environments.  
   :::
3. Review the score  
   Published scores can be viewed at `https://scorecard.dev/viewer/?uri=github.com/{owner-name}/{repository-name}`.
   Start by reviewing the reasons for areas with high weight and low scores.  

   :::info  
   Each check is scored from 0 to 10.  
   The overall score is not a simple average, but a weighted average according to risk category (Critical: 10, High: 7.5, Medium: 5, Low: 2.5).  
   Since the breakdown can differ even with the same overall score, review individual findings in addition to the total score.  
   :::
4. Consider how to respond  
   Determine and implement a response policy.  
   Do not force a response for items that cannot be addressed; accept them instead.  
   After responding, measure again and gradually improve security operations.  

## Measurement Result Output Formats

SARIF (Static Analysis Results Interchange Format) is a JSON-based [standard format](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html) for exchanging static analysis tool results.  
It is used when importing Scorecard findings into GitHub Code Scanning.

In [Scorecard GitHub Action v2.5.0](https://github.com/ossf/scorecard-action/blob/v2.5.0/README.md#inputs), you can specify the following three formats for `results_format`.

* `sarif`: A format for importing into GitHub Code Scanning and similar tools.
* `json`: A format for saving measurement results as JSON.
* `intoto`: A format that wraps JSON measurement results in an in-toto attestation statement.

:::info
The formats that can be specified with `--format` in [Scorecard CLI v5.6.0](https://github.com/ossf/scorecard/blob/v5.6.0/README.md#formatting-results) are text (`default`) and `json`.  
Note that the formats supported by the CLI and Action differ.
:::

## Use Cases

* When you want to review basic security operations, such as OSS reporting procedures and change management.
* When you want to show repository operational status to users and prioritize improvements.
* When you want to integrate periodic measurements into CI and track the state after configuration changes.

## Evaluation Items, Targets, and Response Methods

The following are the evaluation items in Scorecard v5.6.0.  
The risks are categories defined in the same version.  

Descriptions of evaluation items, detection scope, and scoring criteria may change.
Additionally, some items rely on information on GitHub or specific tools and files for detection, so scores may be low even when measures are actually in place.

| Evaluation Item (Risk) | Evaluation Target | How to Improve the Score |
|---|---|---|
| Binary-Artifacts (High) | Whether executable artifacts are included in the source repository | Separate artifacts from source code, do not include unnecessary generated binaries in the repository, and ensure they can be rebuilt from source |
| Branch-Protection (High) | Protection of default and release branches | Restrict force pushes and deletion, and configure PRs, reviews, and required CI checks as far as possible. Also review administrator privileges and bypasses. |
| CI-Tests (Low) | Whether tests are run and pass before PRs are merged | Integrate tests into CI and run them for PRs. |
| CII-Best-Practices (Low) | Whether the OpenSSF Best Practices Badge has been obtained | If obtaining the badge benefits the project, review the requirements and apply. |
| Code-Review (High) | Whether recent changes have been reviewed by humans | Have people review and approve PRs. Reviews by bots, including AI, are not counted. It is difficult for solo developers to continuously receive a high rating. |
| Contributors (Low) | Whether recent changes include contributors from multiple organizations | Determined from GitHub profile Company information and similar data. The highest rating requires contributors from at least three companies, each with at least five commits within the most recent 30 commits. Encourage actual collaborative development and community participation. |
| Dangerous-Workflow (Critical) | Whether GitHub Actions contain dangerous checkouts of untrusted code or script injection | Do not bring untrusted code into privileged execution environments through `pull_request_target` or similar events. Do not directly embed event inputs into shell strings, and minimize permission and secret exposure. |
| Dependency-Update-Tool (High) | Whether Dependabot or Renovate configuration can be detected | Configure an update tool, and continuously review and process the update PRs it creates. Since Scorecard primarily assesses whether the tool is configured, separately verify that PRs are being operated appropriately. |
| Fuzzing (Medium) | Whether OSS-Fuzz, ClusterFuzzLite, or supported fuzzing/property-based testing exists | Start by considering high-risk areas such as input parsers. v5.6.0 detects only supported mechanisms such as `fast-check` for JavaScript/TypeScript. |
| License (Low) | Whether a license indicating terms of use has been declared | Select a license suitable for the project and place a LICENSE file in a recognized format at the repository root. |
| Maintained (High) | Whether the repository has ongoing maintenance activity | Continue responding to issues, updating dependencies, and making necessary fixes. Maintenance status cannot be evaluated until 90 days after creation. |
| Packaging (Medium) | Whether packages are published from CI/CD | Automate releases to registries such as npm. |
| Pinned-Dependencies (Medium) | Whether dependencies used for builds and releases are pinned | Pin GitHub Actions to full commit SHAs and containers to digests, and manage lockfiles for application dependencies. Also use update tools so outdated pinned versions are not left unattended. |
| SAST (Medium) | Whether static analysis such as CodeQL is used | Integrate CodeQL or similar tools into CI and review results on PRs and during scheduled runs. |
| Security-Policy (Medium) | Whether a policy describes vulnerability reporting methods and disclosure policy | Place `SECURITY.md` at the root and describe a secure reporting destination, supported versions, and response policy or guidelines. Also verify that the listed reporting route can actually be used. |
| Signed-Releases (High) | Whether published releases have signatures or provenance information | Attach signature files or provenance recognized by Scorecard to releases. In v5.6.0, detection of signature files scores 8 points, while detection of provenance in `*.intoto.jsonl` format scores 10 points. This check does not validate the authenticity of signatures themselves. |
| Token-Permissions (High) | Whether GitHub Actions token permissions are minimized | Restrict permissions at the workflow top level, and grant only required write permissions on a per-job basis. Avoid `write-all` and properly adjust permissions for each workflow. |
| Vulnerabilities (High) | Whether project and dependency vulnerabilities are checked using OSV | Fix applicable code or dependencies, and if they cannot be fixed, assess impact and alternatives. Even when treating something as an exception, document the reason and do not casually ignore it. |
| SBOM (Medium) | Whether a software bill of materials is created and distributed | Generate an SBOM in CycloneDX or SPDX format and, if possible, publish it alongside release artifacts. Since it is not included in the default check list in the v5.6.0 README, handle it individually as necessary. |
| Webhooks (Critical, Experimental) | Whether tokens that authenticate the sender of repository webhooks are configured | When using webhooks, validate signatures/secrets on the receiving side and manage secrets securely. If there are no target webhooks or results cannot be obtained, verify whether the check is applicable. |

**Branch-Protection**  
[Official description](https://github.com/ossf/scorecard/blob/v5.6.0/docs/checks.md#branch-protection)
* Configure branch protection rules
  * Remove unnecessary bypass settings and apply protection rules to administrators as well
  * ✅ Block deletions
  * ✅ Block force pushes
  * ✅ Require a pull request before merging
    * Required approvals: 2
    * ✅ Dismiss stale pull request approvals when new commits are pushed
    * ✅ Require review from Code Owners
    * ✅ Require approval of the most recent reviewable push
  * ✅ Require status checks to pass
    * ✅Require branches to be up to date before merging
    * Required Status checks: Configure at least one CI job name (for example, build or **test**)
* Configure code owners
  * To require reviews from code owners, a `.github/CODEOWNERS` definition is required.
    ```
    * @github-username
    ```

**CI-Tests**  

It examines GitHub Checks/Statuses for approximately the latest 30 commits and reports successful runs based on wording contained in the `name` attribute.  
Because tools or job names may not be detected, a low score does not necessarily mean tests were not performed.  

In this case, the score decreased with every measurement despite tests running in CI.  
The job that ran tests did not have `test` in its name. When the `name` attribute was changed to `Build, Test and Verify`, the score began appearing.  
This was because including `test` in the `name` allowed Scorecard to detect the CI execution as a test.

:::info  
**Terms that must be included in the name attribute**  

`appveyor`, `buildkite`, `circleci`, `e2e`, `github-actions`, `jenkins`, `mergeable`, `test`, `travis-ci`, `woodpecker`  
:::

**Fuzzing**  
[Fuzzing test example](https://github.com/ubata-mamezou/matrix-renderer/blob/main/test/fuzz.test.js)

**Maintained**  
Maintenance status is not evaluated within 90 days of creating a GitHub repository.  
Because this measurement met that condition, it remained rated at 0.  

**Pinned-Dependencies**  
Pin dependencies by specifying Actions with SHA values.

**Signed-Releases**  
Generate SLSA provenance with the target npm archive as the subject, and save it as a Sigstore bundle. After verifying the bundle, attach it as a GitHub Release asset together with the npm archive.  
Refer to [this file](https://github.com/ubata-mamezou/matrix-renderer/blob/main/.github/workflows/publish.yaml) for the complete code.

```yaml
  # Only related steps are shown

      # Generate SLSA provenance for the target npm archive and register it with GitHub Attestations
      # The OIDC identity makes it possible to verify which workflow run created this artifact
      - name: Attest npm package provenance
        id: attest
        uses: actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4
        with:
          # Make the tarball created by npm pack itself the provenance subject
          subject-path: ${{ steps.package.outputs.path }}

      # Verify the signed provenance bundle, then copy it using a name for Release attachment
      - name: Verify attestation and prepare release assets
        id: release-assets
        env:
          PACKAGE_PATH: ${{ steps.package.outputs.path }}
          BUNDLE_SOURCE: ${{ steps.attest.outputs.bundle-path }}
        run: |
          set -euo pipefail
          BUNDLE_PATH="${PACKAGE_PATH}.sigstore.json"
          # Verify that the subject in the bundle matches this tarball and that publish.yaml in the specified repo signed it
          gh attestation verify "$PACKAGE_PATH" \
            --bundle "$BUNDLE_SOURCE" \
            --repo "$GITHUB_REPOSITORY" \
            --signer-workflow "github.com/$GITHUB_REPOSITORY/.github/workflows/publish.yaml"
          # Attach the verified bundle to the Release and output the path used in the next step
          cp "$BUNDLE_SOURCE" "$BUNDLE_PATH"
          echo "bundle_path=$BUNDLE_PATH" >> "$GITHUB_OUTPUT"

      # --generate-notes uses category settings in .github/release.yml to list PRs since the previous release
      # For an existing Release, do not regenerate notes; replace only the package and bundle
      - name: Publish GitHub release assets
        env:
          GH_TOKEN: ${{ github.token }}
          PACKAGE_PATH: ${{ steps.package.outputs.path }}
          BUNDLE_PATH: ${{ steps.release-assets.outputs.bundle_path }}
          VERSION: ${{ needs.version.outputs.version }}
          TARGET_SHA: ${{ github.sha }}
        run: |
          set -euo pipefail
          TAG="v${VERSION}"
          if ! gh release view "$TAG" >/dev/null 2>&1; then
            gh release create "$TAG" "$PACKAGE_PATH" "$BUNDLE_PATH" \
              --target "$TARGET_SHA" \
              --title "$TAG" \
              --generate-notes
          else
            gh release upload "$TAG" "$PACKAGE_PATH" "$BUNDLE_PATH" --clobber
          fi
```

:::info

The `.sigstore.json` attached by this workflow is a signed Sigstore bundle containing SLSA provenance.  
Scorecard v5.6.0 detects this as a signature file but does not recognize it as provenance, resulting in an actual score of 8 points.  
In the same version, the format detected as provenance and awarded the full 10 points is `*.intoto.jsonl`.  
Note that this check does not validate signatures of attached files.  

:::

**Token-Permissions**  

Minimizing permissions: You can address this by disabling default permissions with `permissions: {}` and granting each job only the permissions it needs.

## Measuring Scores with GitHub Actions

An example workflow that uses Scorecard v5.6.0 and publishes SARIF-format results from GitHub Actions is shown below.  
The triggers supported in the official README for Scorecard Action v2.5.0 are `push` and `schedule`.  
Refer to [this file](https://github.com/ubata-mamezou/matrix-renderer/blob/main/.github/workflows/_scorecard.yaml) for the actual measurement process.

```yaml
name: Scorecard supply-chain security
on:
  schedule:
    - cron: '0 0 * * 0'
  push:
    branches: [ "main" ]

permissions: {}

jobs:
  analysis:
    name: Scorecard analysis
    runs-on: ubuntu-latest
    permissions:
      contents: read
      id-token: write
      security-events: write
    steps:
      - name: Checkout code
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false

      # Measure the score
      - name: Run analysis
        uses: ossf/scorecard-action@fa7117db83c52d787ae5a89f350999701505d78e # v2.5.0
        with:
          results_file: results.sarif
          results_format: sarif
          # Publish measurement results
          publish_results: true

      # Upload measurement results
      - name: Save results for inspection
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          name: scorecard-results
          path: results.sarif
          # Retention period (days)
          retention-days: 5

      # (Appendix) Register measurement results with Code Scanning
      - name: Upload to code-scanning
        uses: github/codeql-action/upload-sarif@9b3254085494b55a0f7c4c2b3d2d52cc712ce370 # v4.39.1
        with:
          sarif_file: results.sarif
```

:::info  
* `id-token: write` is required to register published results.  
* `security-events: write` is required to register results with Code Scanning.
:::

## Measurement Results

These are the results as of reviewing the published report on 2026-12-01 (Scorecard v5.6.0).  
Because the period available for comparing before and after improvements is short, score changes are not conclusively attributed solely to the effects of configuration changes; they are reviewed together with the assessment reasons.

| Item | Changes from 2026-11-27 to 2026-12-01 | As of 2026-12-01 | Assessment Reason / Notes |
|---|---:|---:|---|
| Overall Score | — | 7.7 | Weighted average |
| Branch-Protection | 4 → 9 | 9 | Strengthened protection settings. It did not reach 10 points because the setting to apply rules to administrators is disabled |
| CI-Tests | 4 → 5 | 5 | CI tests were detected in 4 of the latest 8 merged PRs |
| Code-Review | — | 0 | No approved changes could be detected in the latest 30 changes |
| Contributors | — | 0 | No contributing companies or organizations could be detected |
| Maintained | — | 0 | Not subject to evaluation because fewer than 90 days had passed since repository creation |
| Signed-Releases | — | 8 | Detected `.sigstore.json` as a signature file. Provenance was not detected |

Code-Review received 0 points, but instead of making a formal change merely for the score, I accepted the current situation where substantive reviews cannot be obtained.

**OpenSSF Scorecard Report**

![OpenSSF Scorecard Report](/img/blogs/2026/1208_leveraging-openssf-to-enhance-sec-ops/openssf-scorecard-report.png)

**OpenSSF Scorecard History Report**  

This is an image of a daily measurement report that I created myself because I wanted to see how results changed over time.

![OpenSSF Scorecard Report (custom)](/img/blogs/2026/1208_leveraging-openssf-to-enhance-sec-ops/openssf-scorecard-report_custom.png)

## Conclusion

OpenSSF Scorecard can be used not by making the score itself the objective, but as a guideline for reviewing security operations and deciding which items to address and which to accept.  
For individual development, some items are difficult to improve, while others require waiting for time to pass.  
Review the assessment reasons, make decisions appropriate to the actual state of the project, and use periodic remeasurement to improve your operations.

## References

* [OpenSSF Scorecard](https://github.com/ossf/scorecard)
  * [Check items and remediation methods](https://github.com/ossf/scorecard/blob/v5.6.0/docs/checks.md)
  * [FAQ](https://github.com/ossf/scorecard/blob/v5.6.0/docs/faq.md)
  * [Beginner's check guide](https://github.com/ossf/scorecard/blob/v5.6.0/docs/beginner-checks.md)
* [OpenSSF Scorecard GitHub Action v2.5.0](https://github.com/ossf/scorecard-action/blob/v2.5.0/README.md)
* [GitHub Artifact Attestations: Establishing provenance for builds](https://docs.github.com/en/actions/security-for-github-actions/using-artifact-attestations/using-artifact-attestations-to-establish-provenance-for-builds)
* [actions/attest v4](https://github.com/actions/attest/tree/v4)
* [OpenSSF Best Practices](https://www.bestpractices.dev/)
