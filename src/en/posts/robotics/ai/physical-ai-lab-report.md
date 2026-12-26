---
title: >-
  Tackling 100 Teleoperation Drills with Physical AI: An Introduction to the AI
  Robotics Division's Initiatives
author: kazuki-ogawa
tags:
  - ロボット
  - フィジカルAI
  - LeRobot
  - SO-101
  - GR00T
  - MolmoAct2
  - 模倣学習
  - デジタルツイン
  - IsaacLab
  - MuJoCo
  - UR
  - COBOTTA
  - advent2026
date: 2026-12-22T00:00:00.000Z
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

This is the Day 22 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

Hello, I am Ogawa, and this fiscal year I moved from the `Engineering Solutions` Division to the `AI Robotics` Division. (This was a change in the organization name.)  

Previously, an article titled [“Let's Have Fun with Cutting-Edge Robots × AI! A Guide to Experiencing Multimodal AI and Setting Up an Environment with LeRobot and SO-101”](/robotics/lerobot/lerobot_introduction/) was published on this site.  
We have now launched a “Physical AI Application to Robot SI Working Group” within the division, where we are conducting technical validation of VLMs (Vision-Language Models), VLAs (Vision-Language-Action Models), and WAMs (World-Action Models).  

In the first half of this article, I will introduce some of the division-wide initiatives, while in the second half, I will share my own experience tackling “100 teleoperation drills” hands-on.  

## Introducing Our Division's Initiatives

For the first-half section covering “what team members other than myself are working on,” I had AI summarize information from our internal issue management tools and chat discussions.  
Since I did not have enough time to interview everyone and study each initiative in detail, I decided to introduce the WG's activities straightforwardly as an “AI summary section” before I started hallucinating myself.  

### Team Structure and Validation Environment

Although we are a division that handles robot development, the projects and areas of expertise each member has worked on differ, so naturally some members are asking, “What exactly is Physical AI?”  
Since it is important to first get hands-on experience with actual hardware, the WG is divided into two teams based on experience level.  

- **Beginner team**: Learn the fundamentals while working with the low-cost, open-source **SO-101** arm, and create **VLA educational content** for internal use.
- **Experienced team**: Build digital twins, reinforcement learning, and teleoperation environments for industrial robots, and advance **implementations for exhibitions and customer demonstrations**.

I believe the content being created by the beginner team could be used not only for internal education, but also as material for internships aimed at new graduates.

:::info
An internship previously held by the division is introduced in the following article.  
[Introduction to the Robot Development Internship](/blogs/2022/10/14/es-robot-internship/)
:::

![The laboratory](/img/robotics/ai/work-in-the-lab.png)

At our Hachioji Lab, in addition to workspaces for SO-101 units (Nos. 1 through 3), we have actual collaborative robots and machines for training and inference (an RTX 5090-equipped PC / DGX Spark / AWS).  
This environment allows us to complete everything in the lab, from data collection and model training to verification on actual hardware.  

### Experienced Team Initiatives: COBOTTA and Dual-Arm UR5

The experienced team is conducting validation with industrial collaborative robots, with deployment in production environments and demonstration development in mind.  

#### Building a Leader Arm for DENSO COBOTTA

We are building a teleoperation environment for DENSO COBOTTA, assuming VLA utilization in lab automation.  
For the input device, we adopted the open-source leader arm [GELLO](https://wuphilipp.github.io/gello_site/) (using `XC330-T181-T` servo motors) as a base.  

GELLO for the UR5 is scaled down to approximately 0.5 times the size of the actual robot, but because COBOTTA is compact by design, we are proceeding with a design that uses almost the same link lengths as the actual robot (full scale).  
However, when compared side by side, we found that the axis arrangement around the wrist (axes 4 and 5) differs from that of the UR5, so it could not be reused as-is.  

![Comparison of GELLO and COBOTTA axis configurations](/img/robotics/ai/cobotta-gello-axes.png)

We therefore made the following adjustments and are proceeding with fabrication to match COBOTTA's mechanism.  

- **Adjusting the axis configuration and link lengths**: Swapped axes 4 and 5 and matched the DH parameters (the handle section at the tip is reused).
- **Converting STL files into solid models**: Because the publicly available GELLO data was in STL (mesh) format, link shapes could not be edited directly. We modified the L1, L2, and L5 links while moving between mesh and solid models in Fusion, then printed them with a 3D printer.

| Redesigned CAD model (L1, L2, and L5 modified) | Complete set of 3D-printed parts |
| :---: | :---: |
| ![Redesigned GELLO CAD model](/img/robotics/ai/cobotta-gello-cad.png) | ![3D-printed parts](/img/robotics/ai/cobotta-gello-printed.png) |

On the software side, we are adding new robot and teleoperator classes to `lerobot`.  
We are currently implementing acquisition of COBOTTA's current joint angles and camera images (`get_observation`), transmission of angle commands (`send_action`), and acquisition of joint angles from the leader arm (`get_action`).  


#### Towel-Folding Task with Dual-Arm UR Robots

While it is not an industrial application itself, we are validating “towel folding,” a standard task in imitation learning and reinforcement learning, using a white towel from our lab supplies and dual-arm UR robots.  

![Towel folding](/img/robotics/ai/fold-towel.gif)

The validation setup and training conditions are as follows.  

- **Camera configuration**: Three cameras in total: front, right wrist, and left wrist
- **Base model**: `nvidia/GR00T-N1.7-3B`
- **Training conditions**: Collected 80 episodes, `45,000 steps` (batch size 32), language instruction `"Fold the white towel"`

At present, it can fold the towel autonomously to some extent after training on 80 episodes, although this is conditional on an edge of the towel being visible.  
Going forward, we plan to increase the data so it can handle even randomly crumpled initial states.  
We are also working on trying **DAgger** to improve the success rate, as well as adding **HIL (Human-in-the-Loop)** functionality, in which a person performs intervention actions during inference.  

#### Using Simulators: A Digital Twin for Dual-Arm UR5 and Reinforcement Learning

In parallel with teleoperation and imitation learning on actual robots, we are also using simulators such as `MuJoCo` and `Isaac Lab` to advance reinforcement learning and preliminary validation, where it is difficult to accumulate enough trials using actual robots alone.  

The first initiative is the **construction of a digital twin environment for dual-arm UR5 robots**, intended to reduce behavioral discrepancies (the Sim-to-Real Gap) when deploying policies trained in simulation to actual hardware.  
First, we will confirm that behavior matches `URSim`, the official simulator, in `MuJoCo` and `Isaac Lab`, then calibrate errors unique to actual robots, such as backlash and delay.  
The dual-arm UR5 system in our lab combines robots from different generations: a `UR5-CB` on the front-left side and a `UR5e` on the right side. There are subtle differences in some link lengths and in the height of their stands (due to the adjustment bolts). We are also reflecting these individual differences and measured values from the actual robots in the simulation environment.  

The second initiative is validation toward **acquiring humanoid walking motion (locomotion)** using `mjlab`, a `MuJoCo`-based reinforcement learning framework.  
Because targeting a multi-jointed humanoid from the outset would present a high hurdle, we are proceeding step by step as follows.  

1. **Inverted pendulum (Cartpole)**: Learn the basic `mjlab` workflow from task definition through training (`train`) and behavior verification (`play`) using a SwingUp sample.
2. **Two-wheeled inverted pendulum (wheel-based inverted pendulum)**: Learn control using a theme that serves as an intermediate step close to stable control of a humanoid torso.
3. **Humanoid**: Progress to multi-jointed, high-dimensional walking control.

We have currently completed the first step: SwingUp training and motion verification for the inverted pendulum.  
By limiting the number of parallel environments and using the `--gpu-ids None` option, you can easily try everything from training to replaying results even on a laptop without a GPU.  

![Inverted pendulum training results](/img/robotics/ai/cartpole-swingup.gif)

### Beginner Team Initiatives: Developing and Trying Individual Scenarios

For the beginner team, we prepared SO-101 (Leader / Follower) and two cameras (wrist `wrist` + front `front`) as a common environment.  
Members combine building blocks, screws, and other parts, then devise and validate their own scenarios.  

![Work environment](/img/robotics/ai/work-environment.png)


One scenario tried by an earlier member involved blocks colored red, green, and blue arranged within a 3×5 grid area. The task was to “grasp the blue block and place it on top of the green block.”  
The base model used was `nvidia/GR00T-N1.7-3B`, and validation was conducted after training it on 50 episodes.  

![Building blocks](/img/robotics/ai/stack-the-plate.png)

| Test condition | Arrangement pattern | Success rate | Robot behavior |
| :--- | :--- | :--- | :--- |
| Same conditions as training | Horizontal row (red, green, blue from left to right) | 50%–73% (*) | Successfully grasped and stacked blocks (up to 5 consecutive successes) |
| Shift the depth positions | Blocks arranged at varying front-to-back positions | 0% (0/9 total: 3 patterns × 0/3 each) | Stopped without even performing the initial grasping motion |
| Change the color order | “Red, blue, green,” “green, red, blue,” and “green, blue, red” from left to right | 0% (ignored colors) | Regardless of color, moved the block in the third column onto the block in the second column (the placement itself partially succeeded) |

*Tests under the same conditions as training were conducted for each depth row of the 3×5 grid (from the first row in the back to the fifth row in the front).  
The results from back to front were 5/10 (50%), 5/10 (50%), 7/10 (70%), 8/12 (approximately 67%), and 8/11 (approximately 73%), for a total of 33/53 (approximately 62%).

This validation revealed some fundamental considerations for data collection.  
Specifically, these included: “When the blocks are fixed in a horizontal row, the model learns locations rather than colors (moving the rightmost block to the middle),” “the prompt was left as the English sample prompt,” and “when the person pauses momentarily during teleoperation, the inference model also becomes uncertain and stops.”  

---

## Main Topic: Trying 100 Teleoperation Drills

From here, I will discuss my own hands-on validation using the SO-101.  

Drawing on the validation conducted by earlier members, I decided to test whether the robot could distinguish and stack blocks of the same color even when starting from a random initial arrangement.  

The rules were simple.  
I prepared two each of red, yellow, and green building blocks and placed them in the work area with random positions and orientations.  
The task was to grasp blocks of the same color and stack them into pairs, succeeding once three pairs had been made. (The stacking orientation was unrestricted.)  

![Initial arrangement](/img/robotics/ai/random-plates.png)

### Validation Environment and the Feel of Teleoperation

Since the basic environment setup procedure overlaps with the earlier article introduced at the beginning, I will omit it here. This time, I assigned separate roles to my Windows laptop and the lab's Ubuntu machine for training (equipped with an RTX 5090).  

1. **Data collection (Windows PC)**: Connected the SO-101 (Leader / Follower) and two cameras, then recorded episodes through teleoperation while checking video feeds and joint angles in [Rerun](https://rerun.io/).
2. **Data transfer and training (Ubuntu PC)**: Transferred the collected dataset to the training machine via `scp` and trained the model using the GPU.
3. **Inference and motion verification (Ubuntu PC)**: Reconnected the Follower arm and cameras to the training machine and performed rollouts.

![Validation environment](/img/robotics/ai/verification-environment.png)

:::info
**Terminology**
- **Episode**: A unit of data recording one complete task from start to finish (in this case, one episode lasts until all six building blocks have been stacked into three pairs).
- **Rollout**: Making the robot operate autonomously using a trained AI model (executing inference).
:::


When operating teleoperation in the Windows environment, I received warnings that the control loop was running slower than the target 60 Hz depending on the PC's power settings and load.  
Therefore, after reviewing the settings, I started by practicing the operation.  

Here is what it looked like when I actually stacked the building blocks through teleoperation.  

![Teleoperation](/img/robotics/ai/teleoperation.gif)

This shows teleoperation at an early stage. The blocks were sometimes knocked away, and making adjustments to place them was difficult, so fine control was indeed challenging.  
(Before this, I had the opportunity to experience teleoperation at a [UR exhibition](https://www.universal-robots.com/ja/landing-pages/events/collaborate-japan-2026/). When pulling a towel with two arms, it provided enough feedback to feel a plausible resistance, so the difference was enormous.)

Even simply grasping and stacking a block straight requires considerable care, as slight angles and force applied to the leader arm are transmitted directly to the follower side.  
As I became accustomed to it, I was gradually able to stack the blocks faster, which made me realize that humans learn too.  

### I Intended to Stop at 40, but It Turned into 100 Teleoperation Drills

At first, I collected teleoperation data for 40 episodes and thought, “This should be enough,” then sent the data to the training machine (an RTX 5090-equipped Ubuntu PC) and started training.  

Soon afterward, I reported to an in-house expert that I had collected 40 episodes, and received the comment, “If you are making three pairs from random arrangements, 40 episodes may be a bit insufficient.”[^1]  
Not wanting the outcome to be “It cannot perform inference at all...,” I began collecting additional data.  

As a result, I spent **approximately two hours** continuously stacking building blocks.  

As I silently moved the arm, I began to feel that it all came down to the issue of data scale.  
People said things like, “You've been stacking all day,” but I somehow managed to complete 100 episodes.  

### After Approximately 13 Hours of Training, Time for Inference

Using the collected dataset of 100 episodes, I used `MolmoAct2` as the base model and trained it for `30,000 steps`.  
This time, it took **approximately 13 hours** to complete training. (Training is basically an all-nighter.)  

Then, it was time for inference. Here is the memorable **first attempt**.  

![Inference](/img/robotics/ai/robot-inference.gif)

The randomly placed building blocks were stacked by color.  
Amazing.  

### Ten Trials, With a 50% Success Rate  

To measure its actual capability, I performed 10 consecutive trials with different arrangements, separate from the first trial.  

| Trial | Before starting | After completion | Success judgment | Notes |
| :---: | :---: | :---: | :---: | :--- |
| 1 | ![Trial 1 before starting](/img/robotics/ai/trial-01-start.jpg) | ![Trial 1 after completion](/img/robotics/ai/trial-01-end.jpg) | ○ | |
| 2 | ![Trial 2 before starting](/img/robotics/ai/trial-02-start.jpg) | ![Trial 2 after completion](/img/robotics/ai/trial-02-end.jpg) | × | The placement location was poor, and the block slipped off |
| 3 | ![Trial 3 before starting](/img/robotics/ai/trial-03-start.jpg) | ![Trial 3 after completion](/img/robotics/ai/trial-03-end.jpg) | × | The block was oriented vertically while being grasped and was stacked that way |
| 4 | ![Trial 4 before starting](/img/robotics/ai/trial-04-start.jpg) | ![Trial 4 after completion](/img/robotics/ai/trial-04-end.jpg) | × | It somehow stopped midway through |
| 5 | ![Trial 5 before starting](/img/robotics/ai/trial-05-start.jpg) | ![Trial 5 after completion](/img/robotics/ai/trial-05-end.jpg) | ○ | |
| 6 | ![Trial 6 before starting](/img/robotics/ai/trial-06-start.jpg) | ![Trial 6 after completion](/img/robotics/ai/trial-06-end.jpg) | ○ | |
| 7 | ![Trial 7 before starting](/img/robotics/ai/trial-07-start.jpg) | ![Trial 7 after completion](/img/robotics/ai/trial-07-end.jpg) | × | The placement location was poor, causing the second block to touch the table |
| 8 | ![Trial 8 before starting](/img/robotics/ai/trial-08-start.jpg) | ![Trial 8 after completion](/img/robotics/ai/trial-08-end.jpg) | × | The placement location was poor, causing the second block to touch the table |
| 9 | ![Trial 9 before starting](/img/robotics/ai/trial-09-start.jpg) | ![Trial 9 after completion](/img/robotics/ai/trial-09-end.jpg) | ○ | |
| 10 | ![Trial 10 before starting](/img/robotics/ai/trial-10-start.jpg) | ![Trial 10 after completion](/img/robotics/ai/trial-10-end.jpg) | ○ | |

The result was **5 successful trials out of 10, for a 50% success rate**. (I was strict with myself and counted a trial as successful only if all three color pairs remained stacked without collapsing.)  
Also, while this task could be completed by a human through teleoperation in **approximately 20 seconds** once accustomed to it, inference took **approximately 50 seconds**.

There was only one obvious mistake, and my impression was that the other four failures were all close.  
Presumably, trying to eliminate these “near misses” through brute force would require a large amount of additional data collection.  

In the scenario this time, the positions of both the bottom and top blocks in each stack were unrestricted.  
This resulted in variation in the release angle and height, and there were occasions where the arm ended up in a posture near the limit of its range of motion.  
I believe that these factors combined to prevent completely successful outcomes.  

I believe we can reduce these “near misses” by scaling up data collection and incorporating methods such as **HIL (Human-in-the-Loop)**, which is also being explored in the experienced team's towel-folding task.    
At the same time, I felt it was important to define **“the human side's implicit experience and detailed constraints”**—which do not appear in the scenario instructions—as prerequisites for data collection.  

Earlier, I wrote that stacking became faster once I got used to teleoperation, but that was because I was unconsciously making adjustments such as “grasping at positions that are easy to stack” and “stacking in locations with ample range of motion.”  
If such human experience can be properly standardized as rules (context) during data collection, I believe it may be possible to improve the success rate more efficiently without blindly increasing the number of episodes.

## Conclusion

This time, alongside an introduction to our division's initiatives, I shared my experience of completing 100 teleoperation drills with the SO-101.  

There is still much that we are exploring through trial and error, but I hope to continue accumulating knowledge together with everyone in the lab.  

That is all. Thank you for reading.

[^1]: The required number of episodes varies greatly depending on task difficulty and teleoperation skill, so we have not yet reached the stage of establishing a benchmark for how many episodes are sufficient for a given scenario.
