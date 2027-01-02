---
title: >-
  For Training Junior and Mid-Level Engineers: We Have Released a Learning Tool
  for Structured Design Using a “Microwave Oven”
author: takayuki-oguro
date: 2026-12-29T00:00:00.000Z
tags:
  - 構造化設計
  - ソフトウェア設計
  - モデリング
  - 豆蔵の講座
  - 社内研修
translate: true

---

## Summary of This Article

- **Recommended for:** Training coordinators planning software design training or in-house training for junior and mid-level engineers
- **What you can learn with the tool:** The concepts of structured design. You can visually see how a microwave oven operates and how it connects to structure charts and source code (a freely available learning resource that can be used in a browser).
- **Course:** Structured Analysis and Design Course (for corporations, one day, with exercises accounting for half of the time, available onsite and online)

## Introduction

When you hear the term “structured design,” many of you may feel a sense of nostalgia. Data Flow Diagrams (DFDs), structure charts, coupling, cohesion. Among those responsible for employee education, I believe there are people who learned their work alongside these terms when they were younger.

On the other hand, when you ask today's junior and mid-level engineers, most of them do not know about structured design. To be honest, they do not seem particularly interested in it either.

Even so, I believe that now is exactly the time for younger people to learn structured design. In this article, I will explain why, and introduce the learning tool I created as an entry point: “Structured Design Through a Microwave Oven.”

## Why Structured Design Now?

Why was structured design created in the first place?

If you simply write processing procedures one after another without concepts such as modules or classes, there is no problem while the program is small. However, as it grows, it becomes difficult to tell where and what it is doing, resulting in what is commonly called spaghetti code. This is exactly what happened in the past when large programs were written in C and COBOL. The concept of structured design was born from reflecting on that problem.

In fact, the same thing is happening again today. I increasingly see the same kind of spaghetti code as before in programs written in Python and in C# programs written with hardly any use of classes. History really does repeat itself.

That is why I believe it is better to first learn structured design rather than jumping straight into object-oriented programming.

## What Problems Arise if You Proceed Without Learning It?

I feel that if you continue working without learning structured design, it becomes difficult to acquire the following fundamentals:

- The ability to distinguish between good and bad modules
- The ability to distinguish between good and bad ways for modules to connect with one another

As a result, where to split functions ends up relying on each person's intuition. Intuition can sometimes work well, but because you cannot explain why that particular division is good, it becomes difficult to share it with the team or teach it to junior colleagues.

## Structured Design Makes Coupling and Cohesion Easy to Understand

At the core of structured design is the idea of not exposing information inside a function to the outside. If the internal details are not exposed externally, the connections between functions become weaker. This is what is known as loose coupling.

Because structured design deals with the structure of simple functions, it is comparatively easy to understand what it means for functions to be strongly connected—that is, tightly coupled.

Let us consider a microwave oven. For example, if a function that controls heating directly rewrites a variable inside a function responsible for display, the two functions are strongly connected (high coupling). In that case, changing how the display is implemented would require modifying the heating function as well. If you only pass the necessary values as arguments, the connection becomes weaker (low coupling).

There is another point. If a function that controls heating mixes together the calculation of remaining time and the assembly of text displayed on the screen, the role of that function is not well focused (low cohesion). When one function concentrates on one role, it is in a state of high cohesion.

The terms coupling and cohesion also appear in object-oriented programming, but at their roots, they refer to the same concepts of coupling and cohesion found in structured design. However, because object-oriented programming looks at the larger unit of a class, it can make judging coupling and cohesion more difficult.

I believe that object-oriented programming is built upon the concepts of structured design. Therefore, if you first understand coupling and cohesion through structured design, it will directly help when learning object-oriented programming. More importantly, it improves your fundamental sense for evaluating software quality.

## Embedded Control Software Still Runs on Main Loops

I am not saying that modules in modern development must be created using structured design. Creating modules as classes has now become standard practice.

However, in embedded control software, even when modules are created as classes, the entire software system is very often driven by a main loop. Within the main loop, it reads input, determines the state, and decides the output. Repeating this process over and over is what makes the machine operate.

Learning structured design makes it very easy to understand how software behaves in this main loop. This is because you can directly use the perspective of dividing processing into input, transformation, and output, and tracing the flow of values. Even in software created with object-oriented programming, the structured design perspective is useful when tracing behavior in the main loop.

## The Learning Tool We Released

### Structured Design Through a Microwave Oven

The subject is a microwave oven, something found in every household. You can learn by interacting with it simply by opening it in a browser.

<a class="new-tab-link" target="_blank" rel="noopener noreferrer" href="/training/uml/structured_dashboard.html">Open the Learning Tool</a>

The screen displays an illustration of a microwave oven, a structure chart used in structured design, and source code side by side. When you operate the microwave oven, the structure chart and source code move together. You can see how the microwave oven's current action corresponds to a module in the structure chart and to a location in the source code. Everything is visibly connected.

![Screen of Structured Design Through a Microwave Oven](/img/blogs/2026/1229_structured-design-renji/structdesign_renji.png)

It is easy to use. First, try pressing the Start button. The source code advances one step at a time, and in sync with it, the microwave oven illustration moves as though it is heating, while the structure chart also moves along with it.

There are two main things you can learn with this tool.

The first is the connection between design diagrams and source code. You can directly see where the modules drawn in the structure chart correspond to in the source code. I think you will be able to realize that translating design diagrams into source code is actually a simple task. In structured analysis and design, the flow of processing is considered using Data Flow Diagrams (DFDs), which are then translated into structure charts. This learning tool covers only structure charts, but DFDs are covered in the main course.

The second is how values flow through a program. On the screen, processing is divided into input, transformation, and output, connected hierarchically. As you advance through the steps, you can visibly see where values flow from and to, and which processing is operating. Just as looking at a house blueprint lets you imagine a house that has not yet been built, the strength of this learning tool is that you can examine the structure while imagining how it operates.

## For Those Who Want to Learn More: Structured Analysis and Design Course

Mamezou offers the “Structured Analysis and Design Course,” where you can properly learn structured methods. In this course, you can learn the following:

- Why structured analysis and design was created
- The basic concepts of structured methods and the flow from analysis to design
- Coupling and cohesion
- Transformation from Data Flow Diagrams (DFDs) to structure charts
- How to create a data dictionary

After taking the course, you will be able to explain the concept of hierarchically dividing processing, the concept of translating that structure into a structure of functions, and the concept of making the connections between functions loose. This knowledge becomes a foundation for dividing classes in object-oriented programming.

Although it is a one-day course, it is packed with content. Half of the time is devoted to exercises, so it is an easy-to-learn course where you can work hands-on and think through topics while discussing them with the instructor. It can be conducted either onsite or online.

For inquiries about the course, please use the [Mamezou contact form](https://mamezo.tech/corporate/contact/contact3/). Please select “Human Resource Development Services” as the type of inquiry.

## Regarding Use

This learning tool is published for use as a review resource for those who have taken the course and as an entry point for learning. Of course, it may be used for individual study, and employees may also access this page or the learning tool through a link as part of in-house training. Please refrain from copying, republishing, or modifying the learning tool for inclusion in your company's training materials, or from using it for paid training or commercial sales. You are also very welcome to share links to this page or the learning tool as an introduction for people who have not yet taken the course.

## Conclusion

Structured design is often regarded as an old technology. However, the concepts of determining whether modules are good or bad, and whether their connections are good or bad, have not changed at all in modern programming. Rather, I believe that not mastering these basics is one reason why the ability to make classes loosely coupled does not develop easily.

These are precisely the kinds of fundamental things that younger people need to understand properly. I would be pleased if this article helps you recall them, even a little, when considering employee education.

Before considering training, you can first use this learning tool to see what kinds of concepts you will learn.

Once you have grasped coupling and cohesion through structured design, the next step is object-oriented programming. Please also see the article [Overrides and Polymorphism Through a “Microwave Oven”](/blogs/2026/12/29/oo-override-renji/), which uses the same microwave oven as its subject.
