---
title: 打捞零年代免费软件！将创意处理器 iEdit 作为 VS Code 扩展进行式年迁宫（现代化）——迈向 AI Ready 的可视化工具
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

这是[is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/)第 11 天的文章。

## 前言
笔者在零年代初期开发过 Windows 免费软件。也就是所谓的“免费软件作者”。当时制作的是一款名为 iEdit 的创意处理器。

@[og](https://kondoumh.com/software/iedit/)

它通过树视图提供层级结构、通过网络视图提供图结构，并结合文本信息来逐步打磨创意。

![iEdit screen shot](https://kondoumh.com/images/iedit/screen.png)

[イントロダクション · iEdit User's Guide](https://iedit.kondoumh.com/)

即使现在，仍可通过上述页面及 Vector 获取该软件。最后一次发布是在 2018 年，但在撰写本文时，我已确认它仍可在手头的 Windows 11 23H2 环境中运行。

:::info
当时有着还算不错的下载量，曾被收录到汇集 Windows 免费软件的杂志中，也曾刊载于窓の杜，还曾被以《ぷよぷよ》闻名的游戏创作者米光一成先生在其著作中提及。

@[og](https://bookplus.nikkei.com/atcl/catalog/2010/9784532491055/)

许多人将其用于剧本创作等用途，似乎至今仍有人以 iEdit 格式文件发布 TRPG 的游戏剧本。
我之所以会跳槽到 is，也有一部分原因是 is 的高层曾使用过这款软件……
:::

借此式年迁宫，也先展示一下在令和时代年末重现的 VS Code 扩展版 iEdit 截图。

![iedit-vscode screen shot](/img/blogs/2026/1211_migrating-2000s-era-freeware/iedit-vscode.png)

## 过去的现代化尝试与挫折
正如从开头原版的截图中可以看出的那样，零年代初期的 UI 已经显得过时了。iEdit 是使用 C++ 和 MFC（Microsoft Foundation Class Library）制作的。至今为止我曾多次尝试将其现代化。

1. 迁移至最新版 MFC，至少让外观焕然一新  
→ 忘了原因，但最终搁置了（大概是因为仅仅改造外壳无法激起我的积极性。）
2. 将使用 GDI（Windows 旧版 Graphic Device Interface）绘制的图表改为使用 GPU 加速的 Direct2D，使其能够流畅运行  
→ 效果不错，但难以支持供用户注册自定义图形的 Windows 图元文件（wmf/emf 格式），最终放弃
3. 用 WPF 重写：非常优秀的 .NET 桌面应用框架 WPF（Windows Presentation Foundation），作为迁移目标相当出色  
→ 因为第 4 项的 Silverlight 可以实现跨平台部署，所以中止
4. 用 Silverlight 重写：不同于 WPF，在浏览器中运行的 Silverlight。通过 Out of Browser 功能，可以像如今的 PWA（Progressive Web Apps）一样作为桌面应用运行。在 Windows 和 Mac 上都运行得很好  
→ iPhone 出现时，Apple CEO 史蒂夫·乔布斯否定了 RIA（Rich Internet Applications：Flash 和 Silverlight），Silverlight 也随之被束之高阁😭
5. 使用笔者喜欢的 [Electron](/tags/electron/) 或 [Tauri](/tags/tauri/) 重写  
→ 只是想想而已😅

## 作为应用平台的 VS Code Extensions 环境
前些天，我为自己制作的 VS Code 扩展 changelog-support 添加了大纲功能等。由此了解到，利用 VS Code 的功能可以相对轻松地提供丰富的 UI。

@[og](/blogs/2026/10/23/update-my-vscode-extension-after-3years/)

当时我忽然想到：“现在迁移到 VS Code 扩展不是最合适吗？”，于是就尝试做了一个原型。

向 Gemini 咨询后，它认为可以按如下方式实现构成 iEdit 的各个视图。

1. 大纲视图（树视图）  
VS Code API：使用 Tree View API（TreeDataProvider）。VS Code 的树也支持通过拖放进行排序和层级移动（TreeDragAndDropController）。

2. 网络视图（图表）  
VS Code API：使用 Webview API 或 Custom Editor API。通过 HTML/CSS/JavaScript 绘制图形化的节点和链接。与其从零开始操作 Canvas 或 SVG，不如使用 React Flow、Cytoscape.js、vis.js 等用于绘制图网络的 JS 库，这样更容易实现“藤蔓功能”或“思维导图式布局”。

3. 文本视图（节点文本编辑）  
VS Code API：VS Code 标准文本编辑器。通过使用虚拟文档（TextDocumentContentProvider）或作为临时文件打开，可以直接利用 VS Code 强大的文本编辑功能（搜索替换、语法高亮等）。

嗯嗯，果然如此，于是我创建了用于制作原型的仓库。

- [GitHub - kondoumh/iedit-vscode](https://github.com/kondoumh/iedit-vscode)

## 原型的实现
我通过 GitHub Copilot 推进开发。最初输入的提示词如下。

> 我以前做过一个叫 iEdit 的创意处理器，它融合了树视图、网络视图和文本编辑器。我想将其实现为 VS Code 扩展，希望你能协助我制作原型。
>
> https://kondoumh.com/software/iedit/

最初生成的代码库如下所示。采用了 VS Code 扩展的标准结构，并通过 WebView 精心构建 UI。

> **已实现的功能（MVP）**
> - 通过 `iEdit: Open Prototype` 命令启动的 Webview UI
> - 树视图（节点层级）
> - 网络视图（显示同层级节点、节点拖拽、添加链接）
> - 文本编辑器（编辑所选节点的正文）
> - 三视图同步（联动选择）
> - `.iedit.json` 保存/读取（工作区根目录）
>
> **主要文件**
> - package.json
> - src/extension.ts
> - src/webview/main.ts
> - scripts/build.mjs
> - README.md
> - tsconfig.json
> - .vscode/launch.json
>
> **库的选择**
> 此次优先考虑原型开发速度，采用了 vis-network（轻量且 Webview 实现简单）。

我认为这个实现已经足以证明可行。

下面将结合截图介绍主要实现的功能。

### 图表编辑功能
可以执行创建节点、创建链接、重命名、删除等一系列操作。与原版一样，按住 Cmd 键（Windows 中为 Ctrl 键）拖动一个节点时，其他节点也会跟随移动。

![网络视图](/img/blogs/2026/1211_migrating-2000s-era-freeware/network-view.gif)

### 大纲编辑功能
实现了添加子节点、兄弟节点、重命名、缩进、取消缩进、上下移动等大纲操作。

![大纲视图](/img/blogs/2026/1211_migrating-2000s-era-freeware/outline-view.gif)

### 大纲与图表联动
可根据大纲中的选择状态，仅在图表中显示子层级的兄弟节点。这个功能是 Copilot 读完 iEdit 的页面后擅自帮我实现的‼️

![大纲与网络的集成](/img/blogs/2026/1211_migrating-2000s-era-freeware/outline-network-integration.gif)

### 文本编辑功能
原版中枯燥乏味的文本编辑区域，如今也可以采用易于阅读的配色高亮显示 Markdown。

![文本视图](/img/blogs/2026/1211_migrating-2000s-era-freeware/text-view.png)

### 无限 Undo/Redo
可以无限次 Undo/Redo 编辑结果。原版只能 Undo 一次。

### 旧应用数据导入功能
原版 iEdit 具有 JSON 格式的导入和导出功能。原本已经支持纯文本格式和 XML 格式，但考虑到如今不能读写 JSON 可不行，因此在 2018 年的发布版本中努力用 C++ 实现了它（这实际上是最后一次功能添加）。这次的 VS Code 版已经可以读取该 JSON。

下面是在原版 iEdit 中显示与 iEdit 二进制文件一同打包的说明书类文档时的画面。

![原版文档 1](/img/blogs/2026/1211_migrating-2000s-era-freeware/original-doc1.png)
*显示原版示例文档时的画面（概要）*

我将该文档输出为 JSON 格式，让 Copilot 分析后添加了导入功能。虽说是导入，实际上只要把扩展名改为 iedit.json，它就会读取（编辑后将以新格式保存）。

![导入的文档 1](/img/blogs/2026/1211_migrating-2000s-era-freeware/imported-doc1.png)
*导入并显示在 VS Code 版中的画面*

几乎完全一样。读取得很成功。

下面是原版中使用各种模式链接部分的显示效果。

![原版文档 2](/img/blogs/2026/1211_migrating-2000s-era-freeware/original-doc2.png)
*显示原版示例文档时的画面（链接类型）*

尝试在 VS Code 版中显示这一部分。

![导入的文档 2](/img/blogs/2026/1211_migrating-2000s-era-freeware/imported-doc2.png)
*在 VS Code 版中的显示效果*

链接类型等的还原度仍然不高，但已经很接近了。

:::info
此次图表部分使用了名为 vis-network 的图可视化库。在两个节点之间创建双向链接时等，为避免链接重叠显示，我加入了平滑处理，让它们分离显示。原版则提供了“为链接设置途经点、由用户手动弯折”的功能。
:::

能够直接读取并重现 20 多年前在另一款应用中创建的数据，还是颇令人感动的。果然，让数据能够以通用格式读写是正确的做法。

:::info
Copilot 的实现还暴露出一个问题：我用 C++ 写的 JSON 文件居然变成了带 BOM 的 UTF-8 格式😅。
:::

## 与 Copilot 结对编程的情况
虽说是结对编程，但笔者担任导航员，所有实现都由 Copilot 完成。笔者只负责确认内容并批准，循环往复。
我想自己作为导航员做得还不错。毕竟有制作 VS Code 扩展的经验，而且对于 iEdit 而言，我也是“领域专家”💪。

Copilot 飞速制作原型，我正为此赞叹时，反过来还被它表扬了 w

![Copilot Chat1](/img/blogs/2026/1211_migrating-2000s-era-freeware/copilot-chat1.png)

需要选中网络图中的节点和链接来执行编辑操作，但这种命中判定（HitTest）经常出 Bug，每次都请它修复。

![Copilot Chat1](/img/blogs/2026/1211_migrating-2000s-era-freeware/copilot-chat3.png)

这一部分在正式实现时，希望能使用 State Machine 等方式进行重构。

在大纲视图树的展开与折叠部分，稍微有些没有表达清楚（它似乎误以为是 VS Code 的大纲），给它看了截图后立刻就修好了。Copilot 这小子干劲十足 w

![Copilot Chat2](/img/blogs/2026/1211_migrating-2000s-era-freeware/copilot-chat2.png)

以下是原型开发实现的功能列表。

```
- 节点层级管理（树形显示）
- 左侧面板大纲的展开与折叠（▶ / ▼）
- 在侧边栏大纲视图中显示树（与网络视图同步选择）
- 大纲视图的上下文菜单支持 Move Up / Move Down / Indent / Outdent
- 工具栏的 ↑ / ↓ / → / ← 支持 Move Up / Move Down / Indent / Outdent
- 工具栏支持图标显示 + Tooltip（title）
- 同层级节点的网络显示（移动节点、添加链接）
- 自动以曲线分离显示同一节点对之间的多个链接
- 通过 Link Mode（两次点击）直观地创建链接
- 在 Link Mode 中高亮显示网络上的起点节点
- 藤蔓模式（macOS：⌘ + 拖拽 / Windows・Linux：Ctrl + 拖拽）下，链接连接的节点会如弹簧般跟随
- vis-network 标准的多选/多拖拽
- 从网络空白区域的上下文菜单添加 Add Sibling
- 通过 Node Color 按钮打开颜色选择器，并通过 Apply 为所选节点应用颜色
- 针对网络中选中的边编辑 Link Label / Unlink
- 链接编辑（修改标签、删除）
- 编辑所选节点的 Markdown 文本（语法高亮）
- 根据 VS Code 主题变量调整 Markdown 高亮
- 三视图选择同步
- 拖拽调整面板边界（左右 / 上下）
- VS Code 标准的保存/脏状态管理/Undo・Redo（通过 Custom Editor）
- 编辑文本时延迟应用 autosave（优先保障输入体验）
- 保存至工作区根目录下的 `.iedit.json`
- 兼容读取旧版 iEdit JSON（`ieditDoc.nodes` / `ieditDoc.links`）
```

从创建仓库开始，只用了 25 次提交就完成了本文所涉及的范围。

:::info
工作进行到一半时，很快就耗尽了 Copilot 配额，因此设置了额外预算。即便是 Copilot Pro，也可以通过设置额外预算继续工作，而无需升级套餐。我认为这很适合希望暂时进行大量工作的情况。

@[og](https://docs.github.com/ja/copilot/how-tos/administer-copilot/manage-budget-requests)
:::

## 当初使用 MFC 开发原版的原因
MFC 是自 Windows 大约版本 3 起就存在的 C++ UI 框架。微软将其用于 Word 和 Excel 的应用程序基础设施，以库的形式提供给开发者。只需在向导中逐项点击选择，便可获得遵循 Windows 使用规范的应用程序模板。

- 工具栏、菜单栏、状态栏、操作系统标准对话框及树等通用控件
- 多文档界面、通过 Ctrl + N 创建新文档、通过 Ctrl + Tab 切换文档

对于熟悉 Windows 应用的用户而言，即使是第一次接触的应用，也能够预测其行为，因此认知负担较低。

MFC 通常被认为应用开发效率低、生产力不高。当时的业务应用主要采用 Visual Basic / Delphi 等 RAD（Rapid Application Development），但反过来，要在这些开发环境中提供上述那样的 Windows 标准 UX，却是极其困难的。MFC 的 Document-View 架构、命令路由等功能所带来的平台集成感和完成度都非常高。

我选择 MFC，是出于这样的想法：不要用工具独有的操作方式妨碍 Windows 用户自然掌握的应用操作，让他们能够专注于构建创意。

## 传承于 VS Code 扩展生态系统中的 MFC DNA
VS Code 扩展会在名为 VS Code 的 IDE 中打开扩展的编辑器界面，并且可以从 VS Code 菜单执行保存、Undo 等操作。从熟悉 VS Code 的用户能够直观使用这一点来看，它与 MFC 是共通的。

在 MFC 的命令路由中，通过名为 ON_UPDATE_COMMAND_UI 的宏或者说事件处理程序，可以利用命令 ID 集中管理状态，例如“未选择此数据时，将该工具栏按钮和菜单置灰”。
在 VS Code 扩展中，可以在 package.json 中注册命令，使其能够从 VS Code 的命令面板调用，也可以从扩展内部的 UI 调用该功能。这种与平台的亲和性，是与 Electron 等独立应用的粗犷世界截然不同的开发体验。

关于 Undo / Redo，原版虽然实现了 Command 模式，但由于各视图也独自持有状态等原因，无法仅靠简单维护命令历史来实现，因此采用了通过 Memento 模式完整保存状态的实现方式。当然，内存限制也很大，因此设置了次数限制。在 VS Code 版中，VS Code 可以管理 JSON 文件的操作历史，所以只需要让 Webview 检测 JSON 文件的变更并重新绘制即可。

下面展示 MFC 的 Document-View 架构与 VS Code 扩展架构的对比。

![架构对比](/img/blogs/2026/1211_migrating-2000s-era-freeware/arch.webp)

在 MFC 中，CDocument 知晓各个视图（CView 的派生类），并将单独视图对文档所做的变更统一通知给各视图。各视图则在 OnUpdate 事件中进行必要的重新绘制，这是一种 Observer 模式（图左部分）。
在 VS Code 扩展中，文档在 VS Code 的 Extension Host 内作为 TextDocument 进行管理；通过扩展侧 Webview 进程的操作，经由 CustomTextEditorProvider 修改 TextDocument；TextDocument 的更新也会通过 CustomTextEditorProvider 通知给 Webview（图右部分）。

:::info
像架构图右侧那样，用虚线框围住元素的图，原版 iEdit 是能够绘制的，但使用 vis-network 制作的原型版很难实现。因为这不仅仅是绘制图表，还需要踏入绘图工具领域。因此，上面的图是请 Gemini 绘制的。
:::

## 额外内容：让 AI 生成 iEdit 文件
由于变成了 VS Code 扩展，因此可以很方便地请 Copilot 或 Claude Code：“完成 xx，并以 iEdit 格式输出结果”。只要在提示词中告诉它 JSON 文件的格式，就不必搭建 MCP 服务器之类的麻烦东西。

我编写并发送了如下提示词。它会查询 Wikipedia，创建德川十五代历代将军的家谱图，并为每个将军节点编写个人简介。

```markdown:提示词
你是一名 iEdit JSON 生成助手。
请严格遵循以下规范，最终只输出 JSON（不需要说明文字或代码围栏）。

# iEdit JSON 规范
- 根节点是对象
- 必填键：version、selectedNodeId、nodes、links
- version 为 1
- selectedNodeId 必须是 nodes 内存在的 id
- nodes 是数组。每个元素：
  - id: string（唯一）
  - parentId: string | null（仅 root 为 null）
  - label: string
  - text: string（可以使用 Markdown）
  - shape?: "box" | "ellipse" | "roundbox"
  - x、y、nodeColor 可以省略
- links 是数组。每个元素：
  - id: string（唯一）
  - source: string（引用 nodes.id）
  - target: string（引用 nodes.id）
  - label?: string
- JSON 假定为 UTF-8。仅输出有效的 JSON

# 结构规则
- 必须创建 1 个 id="root"、parentId=null 的节点
- 其他节点必须将已有节点 id 设置为 parentId
- 不得重复使用相同 id
- links 的 source/target 必须引用已有 id
- 对于不明信息，不得捏造，须在 text 中明确标注“需确认”

# 输出前自检（内部执行）
1) JSON 语法正确
2) nodes.id / links.id 没有重复
3) parentId/source/target 的引用一致性 OK
4) selectedNodeId 存在
5) root 仅有 1 个

---
请按以下主题生成：
根据 Wikipedia 信息，创建德川将军家（初代～15 代）的 iEdit JSON

附加要求：
- 在 root 下设置“德川将军家”类别
- 创建初代～15 代的每位将军节点
- 使用 parentId 表现家系主脉
- 对于难以通过 parentId 表现的养子、继承、分家等关系，使用 links 补充
- 每个将军节点的 text 为 200～400 字
- 在每个 text 末尾加入“来源：Wikipedia（页面名称）”
- 最终只输出 JSON
```

下面是将输出的 JSON 可视化后的结果。家谱图（Family tree）被展开成树状结构了。当时恰好选中的层级中出现了家纲与纲吉，这让我得知两人原来是兄弟。

![家谱大纲](/img/blogs/2026/1211_migrating-2000s-era-freeware/family1.png)

稍微修改一下提示词。

```markdown:提示词
# 结构规则（重要）
- 必须创建 1 个 id="root"、parentId=null 的节点
- 必须创建 id="tokugawa-shogunate"、parentId="root" 的类别节点
- 将军节点（1 代～15 代）**全部设置为 parentId="tokugawa-shogunate"**
  - 不通过 parentId 链来表现亲子关系（扁平结构）
- 血缘、继承、养子、分家等关系通过 links 表现

# 内容要求
- 创建 1 代～15 代的将军节点
- 每个将军节点的 text 约为 180～350 字
- 在每个 text 末尾加上“来源：Wikipedia（页面名称）”
- 不确定的信息不要断言，明确标注“需确认”

# 质量检查（内部执行）
1) 作为 JSON 有效
2) nodes.id / links.id 没有重复
3) parentId/source/target 的引用一致性 OK
4) root 仅有 1 个
5) 所有将军节点的 parentId 都是 tokugawa-shogunate

请按这些条件生成 JSON。
```

这次顺利展开到了网络中。利用 iEdit 的藤蔓功能可以进行漂亮的布局。虽说吉宗被弄成了家光所生，看起来没有认真读 Wikipedia 😅。

![家谱网络](/img/blogs/2026/1211_migrating-2000s-era-freeware/family2.png)

还尝试分析了 iedit-vscode 项目的 NPM 包依赖关系。技术栈可视化得很不错。

![Npm 依赖关系](/img/blogs/2026/1211_migrating-2000s-era-freeware/package-dependencies.png)

## 结语
以上就是将旧免费软件作为 VS Code 扩展进行现代化的故事。在原版 iEdit 中，我自行实现了各种功能，代码量也非常庞大；而 Copilot 编写的代码并不算多，并且很简洁。我想，这大概是因为编辑文档这一领域与 VS Code 扩展所提供的功能非常契合，从而能够快速制作出成果（站在了名为 VS Code 的巨人肩膀上）。

由于仍是原型，目前尚未发布至 Visual Studio Marketplace，但我计划在年末年初进行细节调整后发布。

如果想稍微试用一下，发布页面中提供了 VSIX 格式的安装程序。请下载后在 VS Code 中打开命令面板，执行 `Extensions: Install from VSIX...`。

@[og](https://github.com/kondoumh/iedit-vscode/releases/tag/v0.1.1-beta.1)
