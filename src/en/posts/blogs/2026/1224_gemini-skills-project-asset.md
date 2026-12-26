---
title: A Mechanism for Sharing Gemini Skills Built with Google Workspace
author: akihiro-ishida
date: 2026-12-24T00:00:00.000Z
tags:
  - Gemini
  - Agent Skills
  - GAS
  - Google Workspace
  - 生成AI
  - advent2026
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

This is the 24th article in the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

I am Ishida from the Agile Group.

In this year's Advent Calendar, Ishihara published “[Why and How to Build Generative AI “Skills” — Trying Various Approaches with Claude Code](/blogs/2026/12/15/why-and-how-to-build-agent-skills/)” on December 15. Skills have become an essential mechanism for making effective use of today's generative AI.

Ishihara's article mainly covered Claude Code for engineers, but as a Scrum Master, I often have opportunities to consider AI adoption across entire projects, including non-engineers. In such environments, Gemini on Google Workspace, which people use regularly, is more familiar.

Of course, skills can also be created in Gemini, but the more useful a skill is, the more likely it is to remain limited to an individual or a small team. I have also felt the challenge in my own work of not being able to build them up as assets for the entire project.

So this time, I created a mechanism for sharing and turning Gemini skills into assets using only Google Workspace. I have also published a GitHub repository for building it and a sample site, which I would like to introduce as well.

- GitHub repository: [mamezou-ishida/gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal) (MIT License)
- Sample site (demo portal): [Gemini Skill Sharing Portal (Sample)](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec)

## Gemini App and Gemini in Chrome Skills: Challenges of Team Sharing

Gemini skills familiar in workplaces that use Google Workspace can be broadly divided into two types: the “Gemini app” and “Gemini in Chrome.”
Gemini app skills can be used on [gemini.google.com](https://gemini.google.com/) and are characterized by being installable and usable through a shared link.
Meanwhile, Gemini in Chrome skills are used in the browser side panel and are suitable for situations where you want to work while referring to the page currently open. These are used by registering prompts in the browser.

Both are very easy to use individually, but when attempting to share them across a team or project while leaving management entirely to each individual, several challenges become apparent.

First, it is unclear who has which skills. Even if useful skills are created, they remain confined to an individual's own environment, are not shared with other members, and become dependent on specific individuals.

Furthermore, if sharing is entirely left to members, customer information or personal information may be included in prompt text, output examples, or reference materials, making it impossible to maintain overall governance.

For engineers alone, managing skills in a Git repository is also an effective approach. However, when operating across an entire project that includes non-engineers, the barrier of Git operations cannot be ignored.
Therefore, this time I created a mechanism completed entirely within Google Workspace, which all members are already familiar with.

## Overview and Core Features of the “Gemini Skill Sharing Portal”

The mechanism released this time consists of only five components: Google Drive (Shared Drives), Google Forms, Google Sheets, Google Chat, and GAS. The overall operational flow is as follows.

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 280}}}%%
flowchart LR
  A["Members<br/>create skills"] --> B["Google Form<br/>skill registration request"]
  B --> C["Official skill registry<br/>accumulation<br/>(Sheets)"]
  C -->|"Form submission<br/>(GAS trigger)"| D["Automatic notification<br/>to Google Chat"]
  D --> E["AI promotion team<br/>reviews and checks<br/>confidential information"]
  E -->|"Change status<br/>to “Published”"| C
  C -->|"Automatic integration"| F["GAS Web App<br/>Official Skill<br/>Portal"]
  F --> G["Search and adopt<br/>(navigate to app /<br/>copy)"]
```

From here, I will introduce an overview of each feature. For detailed specifications such as field definitions and folder operations, please refer to the [gemini-skills-portal README](https://github.com/mamezou-ishida/gemini-skills-portal#readme).

### Shared Drive Storage Folders

To centrally manage skill ZIP files and reference materials, a set of folders organized by purpose is prepared under a Shared Drive. Since files do not need to be placed in individuals' My Drive, this prevents situations where materials become inaccessible when members transfer or leave the organization.

```text
Gemini Skill Sharing/
├── Official Gemini Skill Registry             # Spreadsheet (automatically moved when setup is executed)
├── Official Gemini Skill Registration Request Form   # Google Form (automatically moved when setup is executed)
├── 00_Awaiting Review/                        # Applicants temporarily store skill ZIP files and reference materials before review
├── 01_Skill ZIP Files (for Gemini App)/       # After approval, AI promotion staff move skill ZIP files here
└── 02_Reference Materials/                    # After approval, AI promotion staff move reference materials here
```

### Official Skill Registration Request Form

If you want to register a skill as an official project skill, applications are accepted through a Google Form. The following 12 fields are provided.

- Creator name (required)
- Team/department (required)
- Skill type (required)
- Skill name (required)
- Category (required)
- Purpose/issues to solve (required)
- Prompt text (required)
- Skill sharing link (for the Gemini app; optional)
- Output example (optional)
- Reference material URL (optional)
- Notes (optional)
- Pre-application confirmation items (required)

Details regarding each format and confirmation checklist item are compiled in the repository.

### Official Skill Registry and Google Chat Notifications

Form responses are automatically accumulated in the official skill registry spreadsheet. At the same time, a GAS form submission trigger runs and sends a notification to Google Chat. This prevents applications from being left unnoticed or reviews from being missed. Chat notifications are optional, so issuing and registering an Incoming Webhook is required to use them.

### Review and Approval Flow

When an application is received, the AI promotion team checks whether the prompt text, output examples, or reference materials contain confidential information or personal information. If there are no issues, simply changing the publication status in the registry to “Published” reflects it on the portal site.

### Skill Sharing Portal Site

On the portal site, which runs as a GAS Web App, only skills marked as “Published” in the registry are displayed automatically. Members can search and filter for the skills they need, then start using them by navigating to the installation screen or copying the prompt with a single click.

You can check the actual screens and usability from the [Gemini Skill Sharing Portal (Sample)](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec). Note that because sample data is used, ZIP files and similar files are not provided, and actual skills cannot be added.

## Deployment in Your Own Environment

The mechanism introduced so far can be built in your own Google Workspace or personal Google account using the code from [gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal). When the initial setup is run once, it creates the complete set of folder structure, application form, official skill registry, and notification triggers. However, if no storage destination is specified or a personal account is used, they are created under My Drive. Therefore, a compatible Google Workspace environment and the necessary permissions are required to operate it in a Shared Drive. In addition, deploying the Web App is required to publish the portal site, and registering a webhook is required for Chat notifications.

Two deployment methods are available: setup from the CLI using `clasp`, and manual copy-and-paste instructions that can be completed entirely in the browser without using Node.js. Therefore, even people who do not normally use a CLI can try it without difficulty.

You can customize the portal site title, category list, Shared Drive destination folder ID, and more simply by changing the settings in `src/Config.gs`. For specific setup commands and deployment procedures, please refer to the [gemini-skills-portal README](https://github.com/mamezou-ishida/gemini-skills-portal#readme).

## Technologies and Tools Chosen During Development

### Why I Chose GAS Instead of Google Workspace Studio

Google Workspace Studio was also considered as an automation option for tasks such as notifications when forms are submitted.
However, given that this is a foundation to be continuously operated across the entire project, stability was the highest priority.
As a result, I concluded that adopting GAS, which I am familiar with and whose behavior is easier to understand, was the best choice.

### Using Google's Antigravity for Implementation

Google's Antigravity was used to implement the portal site (Web App) and setup processes.
Although I am not a professional development engineer, consulting with AI as I worked allowed me to build a complete mechanism contained within Google Workspace.
Using AI itself to build a foundation for expanding AI adoption across the team was quite an interesting experience.

## Conclusion

This time, I introduced a mechanism for sharing Gemini skills that is completed entirely within Google Workspace.
It establishes a consistent entry point for applications through forms, along with a review and publication management structure.
Furthermore, by making skills easy to find and use from the portal site, it becomes easier to build up individual productivity techniques as project assets.

I hope this will be useful for workplaces that think, “Git management is too difficult, but we want to share skills across the entire team.”
Detailed specifications and deployment procedures are available in the repository, so please give it a try if you are interested.

- GitHub repository: [mamezou-ishida/gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal) (MIT License)
- Sample site (demo portal): [Gemini Skill Sharing Portal (Sample)](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec)

Going forward, I would also like to work on improving operations after publication, such as understanding which skills are actually used frequently and regularly reviewing outdated skills.
