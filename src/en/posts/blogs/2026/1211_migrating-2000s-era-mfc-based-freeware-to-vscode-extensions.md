---
title: >-
  Salvaging Freeware from the 2000s! Rebuilding the Idea Processor iEdit as a VS
  Code Extension through Shikinen Sengu (Modernization) — An AI-Ready
  Visualization Tool
author: masahiro-kondo
date: 2026-12-11T00:00:00.000Z
tags:
  - 個人開発
  - vscode
  - advent2026
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

This is the Day 11 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction
In the early 2000s, I developed freeware for Windows. I was what you would call a “freeware author.” Back then, I was creating an idea processor called iEdit.

@[og](https://kondoumh.com/software/iedit/)

It was a tool for developing ideas through hierarchical structures in a tree view, graph structures in a network view, and text information.

![iEdit screen shot](https://kondoumh.com/images/iedit/screen.png)

[Introduction · iEdit User's Guide](https://iedit.kondoumh.com/)

Even now, it is distributed through the page above and Vector. The last release was in 2018, but while writing this article, I confirmed that it still works in my local Windows 11 23H2 environment.

:::info
At the time, it had a fairly good number of downloads. It was included in magazines that collected Windows freeware, featured on Madonomori, and Kazunari Yonemitsu, the game creator famous for Puyo Puyo, even mentioned it in one of his books.

@[og](https://bookplus.nikkei.com/atcl/catalog/2010/9784532491055/)

Many people used it for things such as scenario creation, and apparently there are still people distributing TRPG game scenarios as iEdit-format files today.
One reason I ended up changing jobs to Mamezou was that an important person at Mamezou happened to be using this software as well...
:::

With this Shikinen Sengu reconstruction, I would also like to show you a screenshot of the VS Code extension version of iEdit, recreated at the end of the Reiwa era.

![iedit-vscode screen shot](/img/blogs/2026/1211_migrating-2000s-era-freeware/iedit-vscode.png)

## Past Modernization Attempts and Setbacks
As you can see from the screenshot of the original version at the beginning, its early-2000s UI looks dated. iEdit was built with C++ and MFC (Microsoft Foundation Class Library). I have attempted to modernize it several times.

1. Migrate to the latest MFC and at least update its appearance  
→ I forgot why, but this was abandoned. (Probably because I could not get motivated by a revision that only changed the outer shell.)
2. Make the diagrams, which were rendered with GDI (Windows’ old Graphic Device Interface), move smoothly with GPU-accelerated Direct2D  
→ It worked nicely, but supporting Windows metafiles (WMF/EMF format), which users could use to register custom shapes, was difficult, so I gave up.
3. Rebuild it in WPF: WPF (Windows Presentation Foundation) is an incredibly good .NET desktop application framework. It was an excellent migration target.  
→ Cancelled because Silverlight in item 4 was expected to enable cross-platform deployment.
4. Rebuild it in Silverlight: Unlike WPF, Silverlight ran in the browser. With its Out of Browser feature, it behaved like a desktop application, much like today’s PWA (Progressive Web Apps). It worked nicely on both Windows and Mac.  
→ When the iPhone appeared, Apple CEO Steve Jobs rejected RIAs (Rich Internet Applications: Flash and Silverlight), and Silverlight was shelved along with them 😭
5. Rebuild it using [Electron](/tags/electron/) or [Tauri](/tags/tauri/), which I like  
→ I only thought about it 😅

## The VS Code Extensions Environment as an Application Platform
Recently, I added an outline feature to my VS Code extension, changelog-support. I realized that VS Code features can be used to provide rich UI relatively easily.

@[og](/blogs/2026/10/23/update-my-vscode-extension-after-3years/)

At that point, I suddenly thought, “Wouldn’t migrating to a VS Code extension be the best option now?” So I decided to try prototyping it.

When I consulted Gemini, it suggested that each view composing iEdit could be implemented as follows.

1. Outline view (tree view)  
VS Code API: Use the Tree View API (`TreeDataProvider`). VS Code trees also support drag-and-drop reordering and hierarchy changes (`TreeDragAndDropController`).

2. Network view (diagram)  
VS Code API: Use the Webview API or Custom Editor API. Render graphical nodes and links with HTML/CSS/JavaScript. Rather than manipulating Canvas or SVG from scratch, using graph-network rendering JS libraries such as React Flow, Cytoscape.js, or vis.js makes it easier to create features such as “chain mode” and mind-map-like layouts.

3. Text view (editing node text)  
VS Code API: Use VS Code’s standard text editor. By using virtual documents (`TextDocumentContentProvider`) or opening temporary files, you can use VS Code’s powerful text-editing capabilities—such as search and replace and syntax highlighting—directly.

I thought, “Yeah, that’s exactly right,” and created a repository for the prototype.

- [GitHub - kondoumh/iedit-vscode](https://github.com/kondoumh/iedit-vscode)

## Implementing the Prototype
I proceeded with development using GitHub Copilot. The first prompt I submitted was as follows.

> I have an idea processor called iEdit that I created long ago. It combined a tree view, a network view, and a text editor. I would like to implement it as a VS Code extension, and I would like you to help me create a prototype.
>
> https://kondoumh.com/software/iedit/

The initially generated codebase looked like this. It uses a standard VS Code extension structure, with the UI built in a WebView.

> **What was implemented (MVP)**
> - A Webview UI launched by the `iEdit: Open Prototype` command
> - Tree view (node hierarchy)
> - Network view (displaying nodes in the same hierarchy, dragging nodes, adding links)
> - Text editor (editing the body text of the selected node)
> - Three-view synchronization (linked selection)
> - Saving/loading `.iedit.json` files (at the workspace root)
>
> **Main files**
> - package.json
> - src/extension.ts
> - src/webview/main.ts
> - scripts/build.mjs
> - README.md
> - tsconfig.json
> - .vscode/launch.json
>
> **Library selection**
> For this prototype, I chose vis-network because speed of prototyping was the priority (it is lightweight and easy to implement in a Webview).

I think this already resulted in an implementation that looked promising.

Below, I will introduce the main features that were implemented, along with screenshots.

### Diagram Editing Features
It supports a full range of operations, including creating nodes, creating links, renaming, and deleting. Just like the original, dragging one node while holding the Cmd key (Ctrl key on Windows) causes other nodes to follow it.

![Network View](/img/blogs/2026/1211_migrating-2000s-era-freeware/network-view.gif)

### Outline Editing Features
I implemented outline operations such as adding child nodes and sibling nodes, renaming, indenting, outdenting, and moving nodes up and down.

![Outline View](/img/blogs/2026/1211_migrating-2000s-era-freeware/outline-view.gif)

### Integration Between the Outline and Diagram
There is a feature that displays only sibling nodes in the sub-hierarchy in the diagram, depending on the selection state in the outline. Copilot read the iEdit page and implemented this on its own‼️

![Integration of Outline and Network](/img/blogs/2026/1211_migrating-2000s-era-freeware/outline-network-integration.gif)

### Text Editing Features
The text editing area, which was bland in the original, can now highlight Markdown with an easy-to-read color scheme.

![Text View](/img/blogs/2026/1211_migrating-2000s-era-freeware/text-view.png)

### Unlimited Undo/Redo
You can Undo/Redo editing results without limits. The original only supported a single Undo.

### Importing Data from the Old Application
The original iEdit has JSON import/export functionality. It had always supported plain-text and XML formats, but I thought that these days it would be unacceptable not to be able to read and write JSON, so I worked hard to write it in C++ for the 2018 release. (That was effectively the last feature addition.) The VS Code version can now read this JSON.

Below is the original iEdit displaying documentation similar to the manual that is bundled with the iEdit binary.

![Original Doc1](/img/blogs/2026/1211_migrating-2000s-era-freeware/original-doc1.png)
*Displaying the original sample document (overview)*

I exported this document in JSON format, had Copilot analyze it, and added an import feature. Although it is called importing, it will read the file simply by changing the extension to `iedit.json` (and saves in the new format after editing).

![Imported Doc1](/img/blogs/2026/1211_migrating-2000s-era-freeware/imported-doc1.png)
*Displaying it after importing it into the VS Code version*

They are almost identical. It was imported successfully.

Below is how the original displays a section that uses various patterns of links.

![Original Doc2](/img/blogs/2026/1211_migrating-2000s-era-freeware/original-doc2.png)
*Displaying the original sample document (link types)*

I tried displaying this section in the VS Code version.

![Imported Doc2](/img/blogs/2026/1211_migrating-2000s-era-freeware/imported-doc2.png)
*Display in the VS Code version*

The reproduction of link types is still not very accurate, but it feels close.

:::info
For the diagram portion this time, I am using a graph visualization library called vis-network. For cases such as creating bidirectional links between two nodes, I added smoothing to separate them and avoid overlapping links. The original provides a feature where “links can have waypoints, allowing users to bend them manually.”
:::

It was quite moving to have data created in another application more than 20 years ago load and reproduce as-is. Being able to read and write data in a general-purpose format is definitely the right thing to do.

:::info
Copilot’s implementation revealed that the JSON files I had written in C++ were actually in UTF-8 format with a BOM 😅.
:::

## What Pair Programming with Copilot Was Like
Although I call it pair programming, I acted as the navigator and Copilot implemented everything. The cycle was that I reviewed and approved the work.
I think I did a proper job as navigator. I have experience creating VS Code extensions, and I am also a “domain expert” regarding iEdit 💪.

When I was impressed that Copilot was creating the prototype at incredible speed, it complimented me in return lol.

![Copilot Chat1](/img/blogs/2026/1211_migrating-2000s-era-freeware/copilot-chat1.png)

You select nodes and links in the network diagram to perform editing operations, but the hit testing would frequently break, so I had it fix that each time.

![Copilot Chat1](/img/blogs/2026/1211_migrating-2000s-era-freeware/copilot-chat3.png)

When doing a full-scale implementation, this is an area I would like to refactor using something like a State Machine.

There was a slight misunderstanding around expanding and collapsing the tree in the outline view (it seemed to have confused it with VS Code’s Outline), but when I showed it a screenshot, it fixed it immediately. Copilot was really into it lol.

![Copilot Chat2](/img/blogs/2026/1211_migrating-2000s-era-freeware/copilot-chat2.png)

Here is the list of features implemented in the prototype.

```text
- Node hierarchy management (tree display)
- Expand/collapse the left-pane outline (▶ / ▼)
- Tree display in the sidebar outline view (selection synchronized with the network view)
- Move Up / Move Down / Indent / Outdent in the outline view context menu
- Move Up / Move Down / Indent / Outdent via ↑ / ↓ / → / ← in the toolbar
- Toolbar support for icon display + tooltips (title)
- Network display of nodes in the same hierarchy (moving nodes, adding links)
- Automatically display multiple links between the same pair of nodes as separated curves
- Intuitive link creation in Link Mode (two clicks)
- Highlight the source node on the network in Link Mode
- Chain mode (macOS: ⌘ + drag / Windows/Linux: Ctrl + drag), where linked nodes follow with spring-like behavior
- vis-network's standard multi-select/multi-drag
- Add Sibling from the context menu in blank areas of the network
- Open a color picker with the Node Color button and apply the color to selected nodes with Apply
- Edit Link Label / Unlink for selected edges in the network
- Link editing (changing labels, deleting)
- Markdown text editing for the selected node (syntax highlighting)
- Markdown highlighting adjustments based on VS Code theme variables
- Selection synchronization among the three views
- Drag adjustment of pane boundaries (left/right and up/down)
- Standard VS Code save/dirty-state management/Undo and Redo (via Custom Editor)
- Delay autosave updates while editing text (prioritize the typing experience)
- Save to `.iedit.json` at the workspace root
- Compatibility with loading old iEdit JSON (`ieditDoc.nodes` / `ieditDoc.links`)
```

From creating the repository, it took just 25 commits to reach the scope covered in this article.

:::info
I exhausted my Copilot quota very early during the work, so I configured an additional budget. Even with Copilot Pro, you can continue working by configuring additional spending without upgrading your plan. I think this is recommended for cases where you temporarily want to do a large amount of work.

@[og](https://docs.github.com/ja/copilot/how-tos/administer-copilot/manage-budget-requests)
:::

## Why I Originally Developed It with MFC
MFC is a C++ UI framework that has existed since around Windows version 3. Microsoft provides as a library the application foundation it uses for Word and Excel. Simply clicking through selections in a wizard gives you an application template that follows Windows conventions.

- Common controls such as toolbars, menu bars, status bars, OS-standard dialog boxes, and trees
- A multiple-document interface, creating a new document with Ctrl + N, and switching documents with Ctrl + Tab

For users accustomed to Windows applications, even an application they are using for the first time behaves predictably, reducing cognitive load.

MFC was generally considered inefficient for application development and low in productivity. RAD (Rapid Application Development) tools such as Visual Basic and Delphi were mainstream for business applications at the time, but conversely, providing the standard Windows UX described above was extremely difficult in those development environments. The sense of platform integration and completeness provided by features such as MFC’s Document-View architecture and command routing was extremely high.

I chose MFC because I wanted Windows users to be able to use the application controls they had naturally learned without being obstructed by tool-specific operations, allowing them to focus on building ideas.

## MFC DNA Inherited by the VS Code Extension Ecosystem
With VS Code extensions, an extension’s editor screen opens within the VS Code IDE, and operations such as saving and Undo can be performed from VS Code menus. This is similar to MFC in that users familiar with VS Code can use it intuitively.

In MFC command routing, a macro—or rather, event handler—called `ON_UPDATE_COMMAND_UI` allowed state management to be centralized by command ID, such as “when this data is not selected, gray out this toolbar button and menu item.”
With VS Code extensions, you can register commands in `package.json` so they can be called from the VS Code Command Palette, and also invoke those functions from UI within the extension. This affinity with the platform provides a development experience completely different from the rough-and-ready world of standalone applications such as Electron.

For Undo/Redo, although I was able to implement the Command pattern in the original, there were states independently held by each view, so it could not be implemented simply by maintaining a command history. I used an implementation resembling the Memento pattern, retaining the entire state. Naturally, memory constraints were significant, so there was a limit on the number of operations. In the VS Code version, VS Code manages the operation history of the JSON file, so all I have to do is detect JSON file changes in the Webview and redraw.

Here is a comparison of MFC’s Document-View architecture and the VS Code extension architecture.

![Compare Architecture](/img/blogs/2026/1211_migrating-2000s-era-freeware/arch.webp)

In MFC, `CDocument` knows about each view (a derived class of `CView`) and broadcasts changes to the document from individual views to all views. This is an Observer pattern in which each view performs the necessary redraw in the `OnUpdate` event (the left side of the diagram).
In VS Code extensions, the document is managed as a `TextDocument` within VS Code’s Extension Host. Operations in the extension-side Webview process modify the `TextDocument` through `CustomTextEditorProvider`, and updates to the `TextDocument` are also notified to the Webview through `CustomTextEditorProvider` (the right side of the diagram).

:::info
The original iEdit could draw diagrams with elements enclosed in dashed-line boxes, as in the right side of the architecture diagram. However, this was difficult with the prototype built using vis-network, because it requires going beyond simply drawing diagrams into the territory of drawing tools. So I had Gemini draw the diagram above.
:::

## Bonus: Having AI Generate iEdit Files
Now that it is a VS Code extension, it has become easy to ask Copilot or Claude Code to “do xx and output the results in iEdit format.” As long as you teach them the JSON file format in the prompt, there is no need to do troublesome things such as setting up an MCP server.

I wrote and submitted the following prompt. It asks the AI to look up Wikipedia, create a family tree of the 15 Tokugawa shoguns, and write a profile for each shogun node.

```markdown:Prompt
You are an iEdit JSON generation assistant.
Strictly follow the specifications below and output only JSON at the end (no explanatory text or code fences).

# iEdit JSON Specification
- The root is an object
- Required keys: version, selectedNodeId, nodes, links
- version is 1
- selectedNodeId must be an id that exists in nodes
- nodes is an array. Each element:
  - id: string (unique)
  - parentId: string | null (null only for root)
  - label: string
  - text: string (Markdown allowed)
  - shape?: "box" | "ellipse" | "roundbox"
  - x, y, nodeColor may be omitted
- links is an array. Each element:
  - id: string (unique)
  - source: string (references nodes.id)
  - target: string (references nodes.id)
  - label?: string
- JSON is assumed to be UTF-8. Output only valid JSON.

# Structural Rules
- Always create one node with id="root", parentId=null
- For all other nodes, set parentId to an existing node id
- Do not reuse the same id
- links source/target must always reference existing ids
- Do not fabricate unknown information; explicitly state "Needs verification" in text

# Self-check Before Output (perform internally)
1) JSON syntax is valid
2) No duplicates among nodes.id / links.id
3) parentId/source/target references are valid
4) selectedNodeId exists
5) There is one root

---
Generate for the following theme:
Based on Wikipedia information, create iEdit JSON for the Tokugawa shogun family (1st through 15th shoguns)

Additional requirements:
- Place a "Tokugawa Shogun Family" category under root
- Create a node for each shogun from the 1st through the 15th
- Represent the main family lineage using parentId
- Supplement relationships difficult to represent with parentId, such as adoption, succession, and branch families, using links
- The text for each shogun node should be 200–400 Japanese characters
- Add "Source: Wikipedia (page name)" at the end of each text field
- The final output must be JSON only
```

Below is the result of visualizing the output JSON. The family tree was expanded into a tree structure. By chance, I had selected the hierarchy where Ietsuna and Tsunayoshi appeared, and I learned that the two were brothers.

![Family outline](/img/blogs/2026/1211_migrating-2000s-era-freeware/family1.png)

I slightly revised the prompt.

```markdown:Prompt
# Structural Rules (Important)
- Always create one node with id="root", parentId=null
- Always create a category node with id="tokugawa-shogunate", parentId="root"
- All shogun nodes (1st through 15th) must have parentId="tokugawa-shogunate"
  - Do not represent parent-child relationships through a parentId chain (flat structure)
- Represent relationships such as blood relations, succession, adoption, and branch families using links

# Content Requirements
- Create shogun nodes from the 1st through the 15th
- The text for each shogun node should be approximately 180–350 Japanese characters
- Add "Source: Wikipedia (page name)" at the end of each text field
- Do not make definitive claims about uncertain information; explicitly state "Needs verification"

# Quality Checks (perform internally)
1) Valid JSON
2) No duplicates among nodes.id / links.id
3) parentId/source/target references are valid
4) There is only one root
5) All shogun nodes have parentId set to tokugawa-shogunate

Generate JSON under these conditions.
```

This time, it was properly expanded into a network. I was able to arrange it nicely using iEdit’s chain feature. It looks like Yoshimune was born from Iemitsu, so it does not seem to have read Wikipedia very carefully though 😅.

![Family network](/img/blogs/2026/1211_migrating-2000s-era-freeware/family2.png)

I also analyzed the NPM package dependencies in the iedit-vscode project. The technology stack is visualized nicely.

![Npm dependencies](/img/blogs/2026/1211_migrating-2000s-era-freeware/package-dependencies.png)

## Conclusion
That was the story of modernizing old freeware as a VS Code extension. The original iEdit had many things built from scratch and a massive amount of code, but the code Copilot wrote is not particularly large and is simple. I think the domain of document editing matched the functionality provided for VS Code extensions, allowing something to be created quickly—in other words, I was able to stand on the shoulders of the giant called VS Code.

Since this is only a prototype, it has not yet been published on the Visual Studio Marketplace, but I am thinking of making some fine adjustments during the year-end and New Year holidays and publishing it.

If you would like to try it out, a VSIX-format installer is available on the release page. Download it, open the Command Palette in VS Code, and run `Extensions: Install from VSIX...`.

@[og](https://github.com/kondoumh/iedit-vscode/releases/tag/v0.1.1-beta.1)
