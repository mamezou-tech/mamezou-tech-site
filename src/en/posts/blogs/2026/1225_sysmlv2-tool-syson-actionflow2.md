---
title: >-
  Getting Started with SysMLv2 Modeling Using the Free OSS Tool SysON (7):
  Creating Action Flows 2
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

It has been a while since my last post.  
Up to the previous article, I had been using v2025.8.0, but the latest version at the time of writing is now v2026.11.0.  
About a year has passed, and new features and improvements have been progressing.  
This article uses v2026.11.0.

@[og](/blogs/2026/02/12/sysmlv2-tool-syson-actionflow/)

The preview at the end of the previous article indicated that State Definitions and State Usages would be covered next, but this time I would like to look at the differences between v2025.8.0 and v2026.11.0.

## Setting the Theme

A major visual change is that a theme has been applied and elements are now color-coded.  
Previously, everything was displayed as white boxes with black borders, but Parts, Actions, States, Use Cases, and so on can now be distinguished at a glance.  
Because SysML v2 may display various types of elements together in a GeneralView, making them easier to distinguish is very helpful.

![theme colors](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/theme.png)

If elements are displayed as white boxes with black borders, click the kebab button (︙) next to the project name in the toolbar at the top of the screen and select "Settings."  
Under “APPEARANCES” in the Settings tab, turn on the checkbox for "SysON standard diagrams theme" to apply colors.

![set theme](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/set-theme.png)

There are no changes to the basic operations for structural modeling, such as Part Definitions and Part Usages.  
You should be able to model without issues by referring to the previous explanatory articles.  
The area where feature implementation has progressed is behavioral modeling.

Let us try creating the same two ActionFlow diagrams created in the previous article.

## Creating an Action Flow (Part 1) Again

We will create the diagram from slide 30 of "[Introduction to the SysML v2 Language Textual Notation](https://github.com/Systems-Modeling/SysML-v2-Release/blob/2025-12/doc/Intro%20to%20the%20SysML%20v2%20Language-Textual%20Notation.pdf)."

![slide30](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide30.png)

Create the diagram in the same way as before.

When creating a bind from the output Item of "scene" to the input Item of "focus," you may notice that "New Binding Connector As Usage (bind)" does not appear in the menu.

![bind connector](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/nobind.png)

This appears to be a minor issue.  
It was displayed in v2025.8.0, so it will likely be fixed in a future release.  
Here, we will consider a workaround.

When dragging and dropping between Items of an Action Usage, "New Binding Connector As Usage (bind)" appears in the menu.  
First, create a bind between the input and output of "focus," then drag and drop one end of the created bind onto "scene" in "TakePicture."  
A bind can then be created between "scene" in "TakePicture" and "scene" in "focus."

![move bind connector](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/movebind.png)

The connection between "picture" in "shoot" and "picture" in "TakePicture" can also be created without issue in the same way.

![slide30 by syson](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide30-syson.png)

## Creating an Action Flow (Part 2) Again

We will create the diagram from slide 58 of "[Intro to the SysML v2 Language-Graphical Notation.pdf](https://github.com/Systems-Modeling/SysML-v2-Release/blob/2025-12/doc/Intro%20to%20the%20SysML%20v2%20Language-Graphical%20Notation.pdf)."

![slide58](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide58.png)

Follow the steps from the previous article to create the diagram up to the same point.  
In the v2026.11.0 version used here, Fork Nodes and Join Nodes can now be rotated.  
After selecting a Fork Node, right-click it to display the context menu.  
Select "Edit" > "Rotate" from the context menu to rotate the Fork Node by 90 degrees.

![fork node menu](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/fork-menu.png)

Rotate the Join Node in the same way.

![same as the last time](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/actionflow.png)

Next, let us set guards.

Select the flow for which you want to set a guard, select "Show in" > "Explorer," and identify the element in the Explorer displayed on the left.  
Click the kebab button (︙) to the right of the identified element in the Explorer, select "New object," and display the "Create a new object" dialog.

![create a new object dialog](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/object.png)

Select “Literal Boolean” from "Object type" and add Literal Boolean Properties.  
A guard labeled "[false]" is then displayed on the selected flow.

![guard in succession flow](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/guard.png)

To change the guard description, click the kebab icon (︙) on the right side of the element added earlier and select "Edit Expression."  
The "Edit Expression" dialog will appear, where you can change the description.  
Click the "UPDATE" button in the dialog to apply the changes.

(In v2026.11.0, entering "else" in the Expression of the flow leading to done and clicking the "UPDATE" button does not appear to apply the change. This will likely also be fixed in a future release.)

![edit expression](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/edit.png)

The two flows coming out of the decision in the slide 58 diagram have the guard conditions "else" and "anotherDestination," respectively.  
"else" is a reserved word in the SysMLv2 specification, but an Invalid expression error is displayed for "anotherDestination."

![invalid expression](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/invalid.png)

This error indicates that it does not know what "anotherDestination," specified as the guard, refers to.  
Add an Attribute to "transportPassenger," name it "anotherDestination," and then set the guard again.  
The guard can then be configured without errors.  
To add an Attribute, right-click "transportPassenger" to display the context menu.  
Select "Structure" > "New Attribute" from the context menu.

In the figure below, the type of "anotherDestination" is set to "Boolean."  
To configure this, select "anotherDestination" and click (･･･) to the right of "Typed by" in Detail.  
On the right side of the displayed dialog (Choices), select "ScalarValue" > "Boolean," move it to the left side of the dialog (Selected), and click "CLOSE" to apply the setting.

![slide58 by syson](/img/blogs/2026/1225_sysmlv2-tool-syson-actionflow2/slide58-syson.png)

Because "else" could not be entered in "Edit Expression," the guard condition was set to "anotherDestination == false."  
In terms of the model's meaning, this is equivalent to setting "else."

## Conclusion

This time, we used v2026.11.0 to create the same ActionFlows as in the previous article.  
Feature implementation has progressed, and it now appears that ActionFlows can generally be created without issues.  
In addition to structural modeling using Part Definitions and Part Usages, being able to perform behavioral modeling using Action Usages is a significant benefit for users.  
I would like to look at StateTransitions next, but it seems better to wait a little longer.

There are still other features as well.  
I will continue providing explanations, so please look forward to them.
