---
title: 使用免费的 OSS 工具 SysON 开始 SysMLv2 建模（7）～ 创建 ActionFlow 2
author: yasumasa-takahashi
date: 2026-12-25T00:00:00.000Z
tags:
  - SysON
  - SysMLv2
  - MBSE
  - モデリング
image: true
translate: true

---

好久没有发文了。  
此前一直使用 v2025.8.0，但在撰写本文时，最新版本已更新为 v2026.11.0。  
经过约一年的时间，新功能的实现和改进都在持续推进。  
本文将使用 v2026.11.0。

@[og](/blogs/2026/02/12/sysmlv2-tool-syson-actionflow/)

上一篇文章中预告的下一篇内容原计划是 State Definition 和 State Usage，但这次我想先看看从 v2025.8.0 到 v2026.11.0 的差异。

## 主题设置

外观上最大的变化是设置了主题，元素也被赋予了颜色。  
以前所有元素都是白底黑框，但现在 Part、Action、State、Use Case 等元素能够一眼区分开来。  
由于 SysML v2 有时会在 GeneralView 中混合显示多种类型的元素，因此更容易区分它们是非常有帮助的。

![主题颜色](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/theme.png)

如果仍显示为白底黑框，请点击画面顶部工具栏中项目名称旁边的菜单按钮（︙），然后选择“Settings”。  
在设置选项卡的“APPEARANCES”中，勾选“SysON standard diagrams theme”复选框后即可显示颜色。

![设置主题](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/set-theme.png)

Part Definition、Part Usage 等结构建模的基本操作没有变化。  
参考至今为止的讲解文章，即可顺利进行建模。  
功能实现推进较多的是行为建模。

让我们尝试创建与上一篇文章中制作的两个 ActionFlow 相同的图。

## 创建 Action Flow（其一）再现

创建 “[Introduction to the SysML v2 Language Textual Notation](https://github.com/Systems-Modeling/SysML-v2-Release/blob/2025-12/doc/Intro%20to%20the%20SysML%20v2%20Language-Textual%20Notation.pdf)” 第 30 页幻灯片中的图。

![第30页幻灯片](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide30.png)

与上次一样进行绘图。

当要从“scene”创建到“focus”输入 Item 的 bind 时，会发现菜单中没有显示“New Binding Connector As Usage (bind)”。

![绑定连接器](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/nobind.png)

这似乎是一个小问题。  
由于在 v2025.8.0 中该选项是显示的，预计会在后续版本中修复。  
这里我们考虑一种规避方法。

在 Action Usage 的 Item 之间拖放时，菜单中会显示“New Binding Connector As Usage (bind)”。  
首先，在“focus”的输入和输出之间创建 bind，然后将已创建 bind 的一端拖放到“TakePicture”的“scene”上。  
这样便可以在“TakePicture”的“scene”与“focus”的“scene”之间创建 bind。

![移动绑定连接器](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/movebind.png)

“shoot”的“picture”与“TakePicture”的“picture”之间也采用相同方式，即可顺利完成绘图。

![通过 SysON 制作的第30页幻灯片](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide30-syson.png)

## 创建 Action Flow（其二）再现

创建 “[Intro to the SysML v2 Language-Graphical Notation.pdf](https://github.com/Systems-Modeling/SysML-v2-Release/blob/2025-12/doc/Intro%20to%20the%20SysML%20v2%20Language-Graphical%20Notation.pdf)” 第 58 页幻灯片中的图。

![第58页幻灯片](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide58.png)

按照上次的步骤继续绘制到相同的位置。  
本次使用的 v2026.11.0 允许旋转 Fork Node 和 Join Node。  
选中 Fork Node 后右键单击，显示上下文菜单。  
在上下文菜单中选择“Edit” > “Rotate”，Fork Node 将旋转 90 度。

![Fork Node 菜单](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/fork-menu.png)

Join Node 也以同样方式进行旋转。

![与上次相同](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/actionflow.png)

接下来设置守卫条件。

选择需要设置守卫条件的流，选择“Show in” > “Explorer”，在左侧显示的 Explorer 中定位该元素。  
点击 Explorer 中定位到的元素右侧的菜单按钮（︙），选择“New object”，显示“Create a new object”对话框。

![创建新对象对话框](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/object.png)

从“Object type”中选择“Literal Boolean”，并添加 Literal Boolean Properties。  
随后，在选中的流上将显示标有“[false]”的守卫条件。

![后续流中的守卫条件](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/guard.png)

要修改守卫条件的描述，请点击刚才添加元素右侧的菜单图标（︙），并选择“Edit Expression”。  
将显示“Edit Expression”对话框，请在其中修改内容。  
点击对话框中的“UPDATE”按钮后，修改将生效。

（在 v2026.11.0 中，即使在指向 done 的流的 Expression 中输入“else”并点击“UPDATE”按钮，似乎也不会生效。预计这也会在后续版本中修复。）

![编辑表达式](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/edit.png)

第 58 页幻灯片图中，从 decision 分出的两条流分别设置了“else”和“anotherDestination”的守卫条件。  
“else”是 SysMLv2 规范中的保留字，但“anotherDestination”会显示 Invalid expression 错误。

![无效表达式](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/invalid.png)

这是因为无法识别指定为守卫条件的“anotherDestination”是什么。  
为“transportPassenger”添加 Attribute 并命名为“anotherDestination”后，再次设置守卫条件。  
这样便可以无错误地完成设置。  
要添加 Attribute，请右键单击“transportPassenger”以显示上下文菜单。  
请在上下文菜单中选择“Structure” > “New Attribute”。

下图中，“anotherDestination”的类型被设置为“Boolean”。  
要进行此设置，请选择“anotherDestination”，并点击 Detail 中“Typed by”右侧的（･･･）。  
在显示的对话框右侧（Choices）中选择“ScalarValue” > “Boolean”，将其移至对话框左侧（Selected），然后点击“CLOSE”即可完成设置。

![通过 SysON 制作的第58页幻灯片](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide58-syson.png)

由于无法在“Edit Expression”中输入“else”，因此将守卫条件设为“anotherDestination == false”。  
从模型语义上看，这与设置“else”是等价的。

## 总结

这次使用 v2026.11.0 创建了与上一篇文章相同的 ActionFlow。  
随着功能实现的推进，ActionFlow 大致已经可以顺利创建。  
除了使用 Part Definition 和 Part Usage 进行结构建模外，现在还可以使用 Action Usage 进行行为建模，这对用户而言是一项很大的优势。  
接下来本想研究 StateTransition，但看来最好再等待一段时间。

此外，还有许多其他功能。  
我会继续进行讲解，敬请期待。
