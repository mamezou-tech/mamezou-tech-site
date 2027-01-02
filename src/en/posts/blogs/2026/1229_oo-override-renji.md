---
title: >-
  An Introduction to Object-Oriented Training: We Have Released a Learning Tool
  for Understanding Override and Polymorphism Through a “Microwave Oven”
author: takayuki-oguro
date: 2026-12-29T00:00:00.000Z
tags:
  - オブジェクト指向
  - UML
  - モデリング
  - 豆蔵の講座
  - 社内研修
translate: true

---

## Summary of This Article

- **For:** Training managers who are planning object-oriented or design training for new and junior engineers
- **What you can learn with the tool:** Why override and polymorphism lead to designs that are resilient to change. A microwave oven illustration, class diagrams, sequence diagrams, and source code all work together (a free learning resource available in the browser).
- **Courses:** Object-Oriented Orientation (for companies, one day, for those new to object-oriented programming) and the One-Day Object-Oriented Analysis and Design Experience Course (for companies, one day, for those who know a little about object-oriented terminology)

## Introduction

Many people have probably heard the terms override and polymorphism. However, even when they are explained as “the same call produces different behavior,” it can be difficult to grasp how they actually work and what benefits they provide.

Perhaps some of those responsible for employee education feel this way: employees have received object-oriented training, but it is unclear what they should actually be able to do afterward. Even after learning in a classroom setting, people may not know what to do in actual projects or why it matters. In fact, it is quite common for learning to stop at that point.

Because it is difficult to visualize this only in your head, we created a learning tool that lets you directly see how it works. This article introduces the learning tool, “Understanding Override and Polymorphism Through a Microwave Oven.”

## The Most Important Thing to Understand with This Learning Tool

In object-oriented programming, modules are encapsulated around units of things and concepts. This weakens the connections between modules, resulting in loose coupling.

Loose coupling makes components easier to reuse. It also helps limit the scope of impact when something is changed.

Although this may sound simple when expressed in words, this learning tool enables you to understand it concretely and intuitively.

## The Learning Tool We Released

### Understanding Override and Polymorphism Through a Microwave Oven

The subject is a microwave oven. Since it is something everyone knows, you do not need to spend time understanding the subject itself and can focus solely on object-oriented concepts.

The screen displays an illustration of a microwave oven, a class diagram, a sequence diagram, and source code. The class diagram includes the calling-side “Microwave Oven” and an abstract class called “Heating,” which groups together heating methods. Beneath it are concrete classes called “Timed Heating” and “Target Temperature Heating.”

![Screen of Understanding Override and Polymorphism Through a Microwave Oven](/img/blogs/2026/1229_oo-override-renji/oo_renji.png)

<a class="new-tab-link" target="_blank" rel="noopener noreferrer" href="/training/uml/objectoriented_dashboard.html">Open the learning tool</a>

We recommend using it in the following order:

1. First, press the Start button. The source code advances one step at a time. In sync with this, the microwave oven illustration moves as if it were heating something, and the class and sequence diagrams move as well.
2. Next, switch the heating mode using the microwave oven illustration. One of the concrete classes in the class diagram will then be highlighted.
3. Press the Start button once again and proceed step by step. This time, the code for a different concrete class than before will run.

This third step is the main highlight. The calling-side microwave oven only calls the virtual function (abstract function) “Heating.” Nevertheless, depending on the mode, the function of the concrete class that actually runs is replaced. The main process remains the same, while only part of it is replaced and executed. This is override and polymorphism.

Because the calling side does not need to know which heating method will run, you can add a new heating method without changing the calling side. By watching the behavior, you can get a feel for what it means to limit the scope of impact from changes.

## For Those Who Want to Learn More

Mamezou offers courses where you can properly learn object-oriented programming.

- **[Object-Oriented Orientation](https://www.mamezou.com/services/hrd/course_search/es_course_guide/1203):** A one-day course for those encountering object-oriented programming for the first time. You can learn what object-oriented programming is, starting from fundamental concepts such as inheritance and polymorphism.
- **One-Day Object-Oriented Analysis and Design Experience:** This is a newly prepared course. Those who know a little about object-oriented terminology can use their minds and hands to experience its meaning concretely. At the beginning of the course, we explain the background: what problems arose as software developed through structured design became larger, and why object-oriented programming emerged as a result.

Neither course aims merely to help you memorize terminology. Instead, they aim to enable you to explain in your own words why such designs are resilient to change.

For inquiries about the courses, please use the [Mamezou inquiry form](https://mamezo.tech/corporate/contact/contact3/). Please select “Human Resource Development Services” as the inquiry type.

## Terms of Use

This learning tool has been published for use as a review resource for those who have taken the courses and as an entry point for learning. Please refrain from copying, reproducing, modifying, or using the learning tool for purposes such as training or sales. However, we warmly welcome you to share links to this page or the learning tool as an introduction for people who have not yet taken the course.

## Conclusion

Override and polymorphism are ultimately mechanisms for “weakening connections and making systems resilient to change.” The fundamentals of coupling that underpin them can be seen in the article [Understanding Structured Design Through a “Microwave Oven”](/blogs/2026/12/29/structured-design-renji/). Please read it as well.
