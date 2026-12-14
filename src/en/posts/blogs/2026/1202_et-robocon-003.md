---
title: >-
  Looking Back on the ET Robocon 2026 Tokai Regional Competition — Even Though
  AI Made Implementation Faster, Integration Did Not Become Faster
author: ken-murai
date: 2026-12-02T00:00:00.000Z
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags:
  - ETロボコン
  - AI
  - advent2026
translate: true

---

This is the second-day article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

In my previous articles, I introduced my four-year journey in ET Robocon (Part 1) and the pitfalls I encountered when using AI to create models in the Applied Class (Part 2).

@[og](https://developer.mamezou-tech.com/blogs/2026/07/29/et-robocon-001/)

@[og](https://developer.mamezou-tech.com/blogs/2026/09/28/et-robocon-002/)

In this article, I will look back on the subsequent implementation work and the results of the Tokai Regional Competition.

In fiscal year 2026, we challenged the Applied Class for the first time and created models through requirements analysis and system analysis. On the other hand, various issues remained in implementation and verification on the actual robot.

This time, I will introduce not only the competition results, but also the issues that became apparent as we looked back on the development process.

## 1. Results of the Tokai Regional Competition

An overview of ET Robocon is provided in the Part 1 article. The results of the Tokai Regional Competition are available on the official website.

@[og](https://www.etrobo.jp/tokai2026_result/)

The results for our team, FUNCTIONZ, were as follows.

| Item | Result |
| ------ | ------ |
| Overall ranking | 5th place |
| Model review | 2nd place |
| Competition ranking | 6th place |

In the model review, we placed second in the Applied Class, after also placing second in last year's Basic Class. However, the gap from first place was substantial, and we had not yet reached a level where we could stand alongside the top teams.

We also placed sixth in the competition. While we achieved a certain level of success in both the model and competition categories, this was a competition where we keenly felt the gap between us and the award-winning positions.

## 2. Runs on the Day of the Competition

![Left: The course for the ET Robocon 2026 Tokai Regional Competition. Red, blue, and yellow gates are arranged in the white area, and in the foreground are the robot and colored bottles to be transported in the bottle carry task. Right: The second run. Two robots are running on the course from the start area.](/img/blogs/2026/1202_et-robocon-003/et_robocon_tokai2026_photos.png)
*Left: Practice run at the competition. Right: The second run.*

The competition first involves a basic run in which the robot follows a line toward the intermediate gate, with points awarded according to the time taken. Next, bonuses can be earned by clearing tasks such as the bottle carry. There are three tasks: bottle carry (transporting colored bottles to specified positions), ET Sumo (pushing bottles placed inside a circular boundary out of the boundary), and ET Rally (passing through designated gates in sequence). Points are awarded for each task. Additional points are also awarded for stopping at the designated goal position, and teams are evaluated based on their total score.

There are two opportunities to run in the competition, and the higher score from the two runs is used for evaluation.

### First Run

For the first run, we used a stable version of the program that could reliably reach the goal with the minimum required functionality, centered on line tracing.

It did not support additional tasks such as bottle carry; the configuration was intended first and foremost to secure points reliably.

The robot ran as expected and successfully reached the goal.

### Second Run

For the second run, we deployed a program that included attempts at additional tasks such as bottle carry.

However, immediately after passing through the intermediate gate, the robot went off course before beginning the bottle carry task and had to retire.

The result reflected the fact that we had not developed the system to a level of completeness sufficient to tackle the additional tasks.

## 3. Review of Implementation and Integration

### AI Improved the Initial Speed of Implementation

As mentioned as a future prospect in the Part 1 article, this fiscal year we used AI not only for model creation but also for implementation.

The area where we particularly felt its effectiveness was the time required to turn ideas for desired behavior into code.

For example:

- Decision-making logic using sensors
- Methods for implementing state transitions
- Initial drafts of control logic
- Researching how to use libraries

Through dialogue with AI, we were able to obtain implementation proposals for such tasks in a short time.

As a result, for the functions assigned to each member, we were able to reduce the time from conceptualizing behavior to creating a prototype.

On the other hand, although AI made it faster to prototype individual functions, integrating them into a single completed system was a separate challenge. This was the same pattern as described in Part 2: even if AI can quickly create initial drafts of model diagrams, such as requirements diagrams and system analysis diagrams, checking consistency and performing integration still takes time.

### We Were Able to Divide Responsibilities by Function

This fiscal year, we proceeded with development by dividing responsibilities according to function.

Each member was able to work on implementing their assigned function, allowing us to develop in parallel.

However, we were unable to complete each function to a level where it worked sufficiently well on the actual robot.

### We Could Not Decide When to Proceed with Integration

The biggest issue this time was that we could not decide when to integrate the individual functions.

Although development of each function was progressing, the criteria for deciding:

- When to integrate
- What state the functions needed to be in before integration

were not clear.

As a result, individual development continued for too long, and integration work and adjustments became concentrated immediately before the competition.

Ideally, we should have integrated at an early stage and improved completeness while identifying problems, but we were unable to secure sufficient time for that.

### Too Many Branches Diverged

We used Git to proceed with development, but branches multiplied as we went through repeated trial and error.

As individual improvements progressed on each branch, it became difficult to understand:

- Which changes should be incorporated
- Which branch should be used as the base
- What should be verified after integration

This made the integration work itself more complex.

We realized the importance of continuously maintaining a state in which integration is possible.

### There Were Also Issues with How We Conducted Actual-Robot Verification

Another major issue was verification on the actual robot.

As introduced in Part 1, we worked on preparing the course environment and held several opportunities for the team to gather and conduct actual-robot verification. However, we had not sufficiently organized in advance:

- What we would confirm during each session
- Which problems we would isolate
- What the success criteria would be

As a result, we were unable to make effective use of our valuable actual-robot verification time, and we could not make sufficient progress in improving the accuracy of basic movements such as straight driving and turning.

## 4. Review of Model Creation (Analysis and Design)

This fiscal year, we conducted the following for ET Rally:

- Use case analysis
- Risk analysis using FMEA
- Requirements analysis
- System analysis

In particular, creating models while being conscious of the connections among requirements, risk countermeasures, and design was a major learning experience as we took on the Applied Class.

On the other hand, although we placed second in the model review, the gap from the top team was substantial, and we realized that many areas for improvement remained in the models themselves.

In the model review feedback, we received comments regarding topics such as system boundaries, the connection from requirements to design, and the representation of state transitions. One example was that, because we created a model specialized for ET Rally, our consideration of models for other functions was insufficient.

Additionally, the issues we felt during model creation had aspects in common with the issues that occurred during implementation. While AI can efficiently create initial drafts of model diagrams, humans still need to check consistency among the models and ensure alignment across the entire team.

## 5. What We Would Do Next Time

Based on this reflection, we would like to proceed as follows on the next opportunity.

1. **Set the integration date in advance**: Even if functions are not complete, integrate them on the scheduled date and identify problems early.
2. **Keep the main branch runnable at all times**: Merge branches within a short period and do not allow them to diverge for too long.
3. **Write down verification items and success criteria before actual-robot testing**: Use the valuable time when the team can gather with a clear understanding of what will be verified.
4. **Confirm the relationship between models and implementation early**: Make it possible to trace where in the implementation the risk countermeasures considered in the models have been incorporated.

## Conclusion

Our overall fifth-place result allowed us to understand the current capabilities of our team.

Looking back on this activity, the main issues were not the algorithms or implementation technologies themselves, but rather aspects related to the development process, such as:

- Decisions about moving forward with integration
- Branch management
- Planning actual-robot verification

Even if we can build individual functions, integrating them, verifying them sufficiently on the actual robot, and improving their completeness present a different kind of difficulty.

This year, we also used AI for both model creation and implementation. While AI clearly reduced the time required to turn ideas and concepts into tangible results, we also realized that the processes of integrating deliverables, verifying them, and improving their completeness remain the role of humans.

In the Part 2 article, I introduced how AI improved the initial speed of model creation, but organizing and integrating requirements and designs still required considerable time. Similarly, in this implementation effort, AI made the implementation of individual functions faster, but integration and verification needed to complete the system did not become easy.

AI is a powerful tool for supporting development, but it is not itself a shortcut to completion. Through ET Robocon, we gained many insights into models, implementation, and development processes.

If we have the opportunity to participate in the future, we would like to apply the lessons learned from this experience, proceed with integration at an earlier stage and planned actual-robot verification, and aim for further improvement in both the model and competition aspects.
