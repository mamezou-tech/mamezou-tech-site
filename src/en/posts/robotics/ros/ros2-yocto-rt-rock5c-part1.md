---
title: >-
  Six Things Learned from Measuring 1 ms ROS 2 Control Cycles on Three Ubuntu
  and Yocto Kernels for ROCK 5C
author: tomotaka-maruyama
date: 2026-12-18T00:00:00.000Z
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags:
  - ROS2
  - Yocto
  - リアルタイム
  - ubuntu
  - advent2026
translate: true

---

This article is the 18th day article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

This is my first post.

:::alert
The ROCK 5C used in this article was imported from overseas, and its Wi-Fi and Bluetooth wireless modules did not have the Japanese technical conformity certification mark (Giteki mark).
Emitting radio waves from wireless devices without the Giteki mark in Japan may violate the Radio Act.
In this article, verification was conducted after disabling wireless functionality.
:::

## TL;DR

**Main results**

- On ROCK 5C Ubuntu (kernel 6.1, PREEMPT_VOLUNTARY), when under load, there were runs where the maximum ROS 2 timer period deviation reached the 2 ms range even with priorities assigned.
  This does not meet this article's criterion of keeping the maximum deviation below 1 ms.
- When built with Yocto (kernel 6.18) and priorities assigned, the maximum deviation under load was 149–162 µs with the standard kernel (PREEMPT), and 99.3–110 µs with the PREEMPT_RT kernel.

**Interesting findings**

- Even with PREEMPT_RT, deviations in the millisecond range occurred when priorities were not assigned.
- The roughly 9 ms kernel wake-up latency on Ubuntu was caused by `madvise` calls made by the load tool, `stress-ng`.
- The difference introduced by PREEMPT_RT did not appear in ROS 2 communication latency.
- Isolating CPUs reduced wake-up latency on those CPUs to 5 µs, but ROS 2 timer deviation of 142–166 µs remained (when DDS threads were also run on the same CPU at the same priority).
- With Yocto RT, millisecond-scale outliers in kernel wake-up latency sometimes appeared more often when there was no load.
- With Yocto RT, only the first response through ROS 2 took 1.1–2.1 ms (presumably related to `mlockall`, which locks memory).

**The author's view**

- I believe that the difference in deviation is due more to kernel differences (the preemption model and version) than to the OS type.
  I have not yet tried replacing only the kernel while keeping Ubuntu.
- If guaranteeing an upper bound on latency is a requirement, it is better to move the control loop out of Linux and run it on an RTOS or bare metal.

## 1. Introduction

This article is intended for people using ROS 2 on Ubuntu who are concerned about control-cycle deviation, and for those deciding whether the standard Ubuntu kernel is sufficient or whether to build with a kernel using a different preemption model, such as PREEMPT_RT.
The assumed background knowledge is Linux command-line operation and ROS 2 basics (nodes, topics, and timers).

When using ROS 2, Ubuntu Server is often chosen.
Among the Tier 1 OSes for ROS 2 Jazzy, Ubuntu 24.04 is the only one that can be installed using apt ([REP 2000](https://www.ros.org/reps/rep-2000.html)).
This raised the following question.

> “When running ROS 2 nodes with a 1 ms period on Ubuntu Server, how large can the maximum deviation become?”

I used whether the maximum deviation of the ROS 2 timer period stays below 1 ms when priorities are assigned as the criterion.
Deviation is the absolute difference between the interval of two adjacent callbacks and the specified 1 ms period.
[Figure 1-1](#fig-1-1) shows the flow of 1 ms periodic control and the range measured as deviation in this article.

![In 1 ms periodic control, the deviation until the system wakes up each period, along with input, computation, and output processing, share the 1 ms time slot. In periods with larger deviation, the remaining wait time becomes shorter. The measurement node in this article records timestamps in callbacks and measures the difference between the interval of two adjacent callbacks and 1 ms as deviation.](/img/robotics/ros/ros2-yocto-rt-period-timeline.png)
*<a id="fig-1-1"></a>Figure 1-1: Flow of 1 ms periodic control and the range measured as timer deviation in this article (values are not measured values)*

This article introduces the main results of measuring three OSes and six findings discovered during the measurements.
Details of how the Yocto images were built and the measurement conditions are planned for later articles.

The following table summarizes Linux and ROS 2 terminology used in this article.

| Term | Meaning |
|---|---|
| <span style="white-space: nowrap">DDS</span> | The mechanism ROS 2 uses for communication between nodes (Fast DDS, the default in this article).<br>It runs multiple communication threads inside a node process. |
| <span style="white-space: nowrap">Yocto</span> | A framework for creating Linux images for embedded devices by building them from source. |
| <span style="white-space: nowrap">User space</span> | The area where applications, such as ROS 2 nodes, run.<br>It is separate from the area where the kernel runs (kernel space). |
| <span style="white-space: nowrap">System call</span> | The interface through which a user-space process requests processing from the kernel. |
| <span style="white-space: nowrap">Preemption</span> | Interrupting a currently running task to switch to a higher-priority task. |
| <span style="white-space: nowrap">PREEMPT_RT</span> | A kernel configuration that makes most kernel processing interruptible. |
| <span style="white-space: nowrap">SCHED_FIFO</span> | A scheduling policy that runs higher-priority tasks first.<br>Used for “with priority” in this article. |
| <span style="white-space: nowrap">SCHED_OTHER</span> | Linux's default scheduling policy.<br>Tasks share CPU time with one another.<br>Used for “without priority” in this article. |
| <span style="white-space: nowrap">Wake-up latency</span> | The time from a timer deadline until a waiting task actually begins execution. |
| <span style="white-space: nowrap">cyclictest</span> | A standard tool for measuring wake-up latency. |
| <span style="white-space: nowrap">timerlat</span> | A tool that wakes a priority-assigned thread using a kernel timer and measures wake-up latency (`rtla timerlat`). |
| <span style="white-space: nowrap">Trace</span> | Recording events occurring inside the kernel, such as task switches and function calls, with timestamps. |
| <span style="white-space: nowrap">Page</span> | The unit by which the kernel manages memory.<br>In the environment used in this article, one page is 4 KiB. |
| <span style="white-space: nowrap">madvise</span> | A system call for informing the kernel how memory will be used. |
| <span style="white-space: nowrap">mlockall</span> | A function that locks a process's memory into physical memory. |
| <span style="white-space: nowrap">CPU isolation</span> | Preventing ordinary tasks and interrupts from being assigned to specific CPUs. |
| <span style="white-space: nowrap">fair server</span> | A kernel mechanism that reserves time for non-priority tasks to run even when priority-assigned tasks continuously use the CPU. |
| <span style="white-space: nowrap">glibc and arenas</span> | glibc is the C standard library.<br>An arena is a source memory region from which glibc allocates memory using `malloc`. |

## 2. Measurement Method

### 2.1 The Three OSes Compared

During the AliExpress Singles' Day sale, I purchased a Radxa [ROCK 5C](https://docs.radxa.com/en/rock5/rock5c) (Rockchip RK3588S SoC, 4 GB memory) ([Figure 2-1](#fig-2-1)).

![The purchased ROCK 5C](/img/robotics/ros/ros2-yocto-rt-rock5c-board.jpg)
*<a id="fig-2-1"></a>Figure 2-1: The purchased ROCK 5C (4 GB model)*

However, Radxa's [official OSes](https://docs.radxa.com/en/rock5/rock5c/download) did not include Ubuntu, so the only available option was the community-maintained [ubuntu-rockchip](https://github.com/Joshua-Riek/ubuntu-rockchip).
(What a problem...)
This image has no package-based way to install a PREEMPT_RT kernel, and the project itself was archived on 2026-04-29.
Kernel updates also stopped at `6.1.0-1026`, released on 2024-09-29 through the [PPA](https://launchpad.net/~jjriek/+archive/ubuntu/rockchip) (confirmed on 2026-12-03).
There is also a way to build and replace only the kernel while staying on Ubuntu, but I have not tried it in this article.

Therefore, as comparison targets, I built images with the standard kernel and the PREEMPT_RT kernel using [Yocto](https://www.yoctoproject.org/).
Because Yocto builds images from source, including the kernel, the initial build takes several hours, but kernel updates can also be incorporated manually.
Yocto RT was created by adding `CONFIG_PREEMPT_RT=y` to the standard Yocto kernel configuration.
As a result, settings incompatible with PREEMPT_RT, such as THP (a mechanism by which the kernel automatically uses large pages), are automatically disabled.
The kernel differences among the three OSes are shown in [Table 2-1](#tbl-2-1).

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-1"></a>Table 2-1: Kernels of the three OSes compared</em>

| OS | Kernel | Preemption model |
|---|---|---|
| Ubuntu | `6.1.0-1025-rockchip` from ubuntu-rockchip v2.4.0<br>(Ubuntu 24.04 Server) | PREEMPT_VOLUNTARY |
| Standard Yocto | `linux-yocto` 6.18.52 from<br>Yocto Wrynose | PREEMPT |
| Yocto RT | Same as above | PREEMPT_RT |

The preemption model configures the scope in which kernel processing can be interrupted to switch to a higher-priority task.
PREEMPT_VOLUNTARY switches only at designated points, while PREEMPT switches outside critical sections such as periods in which a spinlock is held.
PREEMPT_RT further replaces many spinlocks with interruptible locks and turns interrupt processing into threads, expanding the scope where switching is possible ([`Kconfig.preempt`](https://raw.githubusercontent.com/torvalds/linux/v6.18/kernel/Kconfig.preempt)).

The same versions of ROS 2 and DDS were used on all three OSes ([Table 2-2](#tbl-2-2)).
The DDS was Fast DDS, the default for ROS 2 Jazzy.

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-2"></a>Table 2-2: ROS 2 and DDS common to the three OSes</em>

| Software | Version |
|---|---|
| ROS 2 | Jazzy |
| DDS | Fast DDS 2.14.7 |

### 2.2 The Four Metrics Measured

The following four metrics were measured.
The numbers correspond to those in [Figure 2-2](#fig-2-2).

| Metric | Measurement method |
|---|---|
| <span style="white-space: nowrap">1. Kernel wake-up latency</span> | Place one [`cyclictest`](https://git.kernel.org/pub/scm/utils/rt-tests/rt-tests.git/) thread on each of all eight CPUs. |
| <span style="white-space: nowrap">2. ROS 2 timer period deviation</span> | Record callback timestamps on the board using a custom node with a 1 ms periodic timer. |
| <span style="white-space: nowrap">3. ROS 2 message latency</span> | Send 1 KiB messages 1,000 times per second to another process using [`performance_test`](https://gitlab.com/ApexAI/performance_test). |
| <span style="white-space: nowrap">4. Pulse response</span> | Input pulses to a GPIO from an Arduino-compatible device, pass through two ROS 2 nodes, and respond on another GPIO. |

The four metrics differ in where their measurement start and end points lie among the hardware, kernel, and user space.
Kernel wake-up latency is measured from a timer interrupt until user-space `cyclictest` begins running.
The two ROS 2 metrics are measured inside and between user-space nodes (timer waiting and communication between nodes also pass through the kernel internally).
Pulse response is measured from the kernel through a round trip to user space until output reaches a pin.

![Colored arrows show where each of the four metrics begins and ends across hardware, the kernel, and user space. Kernel wake-up latency is measured from a timer interrupt to cyclictest; ROS 2 timer period deviation is the interval between adjacent callbacks within a node; ROS 2 message latency is measured from the sending node through DDS to the receiving node; and pulse response is measured from when the GPIO driver records an input until it passes through the response program and is output on pin 40.](/img/robotics/ros/ros2-yocto-rt-diagram-measure-layers.png)
*<a id="fig-2-2"></a>Figure 2-2: Ranges measured by the four metrics*

### 2.3 Priority and Load Conditions

The four metrics were measured under combinations of the following conditions.

- **With priority**:
  Run at SCHED_FIFO priority 80, with memory locked using `mlockall`.
  SCHED_FIFO is a policy that runs higher-priority tasks first and does not preempt tasks that have the same priority.
  Priority was assigned to processes, and the processes measured for ROS 2 were pinned to a single CPU using `taskset`, so DDS threads also used the same priority and CPU.
  However, `performance_test`, used to measure ROS 2 message latency, did not use `mlockall`.
- **Without priority**:
  Linux's default scheduling policy (SCHED_OTHER), the same as `ros2 run`.
- **With load**:
  Continuously run `stress-ng --cpu 8 --cpu-method matrixprod --vm 2 --vm-bytes 512M --io 1`.
- **Without load**:
  Do not run `stress-ng`.

The RK3588S has power-efficient Cortex-A55 cores for CPU0–3 and high-performance Cortex-A76 cores for CPU4–7.
The ROS 2 timer node was placed on CPU4. For measurements using two nodes, the sending side (input side) was placed on CPU4 and the receiving side (output side) on CPU5.
CPU frequencies were fixed, and each condition was measured for five minutes per run, two to three times (for the three-OS comparison, every metric was measured three times on standard Yocto and twice on Ubuntu and Yocto RT).
The values in the tables are the smallest and largest among the maximum values from each run for each condition.
Because there were few runs, non-overlapping ranges are only an indication of a difference, not a statistically confirmed difference.

The first ROS 2 timer period can deviate significantly toward the shorter-than-1-ms side only once immediately after measurement begins.
In 14 of 43 measurements, the maximum deviation occurred in this first period, and in all 14 cases it was on the shorter side.
Even in runs where the first period was longer than 1 ms, the maximum deviation was 19 µs.
Because I wanted to compare period deviations while continuously running, I excluded the first period.
The reason for the deviation toward the shorter side has not been investigated.

Comparing the three OSes alone took approximately 16 hours, and approximately 26 hours including additional measurements.
(This took an incredibly long time...)
Claude (Anthropic), a generative AI, was used to run and aggregate the measurements, and the numerical values were checked against the original data.

## 3. Six Things Learned from the Measurements

### 3.1 Even with Priority, the PREEMPT_VOLUNTARY Kernel Had Runs Exceeding 1 ms

The maximum ROS 2 timer period deviation under load is shown in [Table 3-1](#tbl-3-1) and [Figure 3-1](#fig-3-1).

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-1"></a>Table 3-1: Maximum ROS 2 timer period deviation under load (excluding the first period)</em>

| OS | Without priority | With priority |
|---|---|---|
| Ubuntu | 18.6–19.4 ms | 2.1–2.3 ms |
| Standard Yocto | 6.5–13.4 ms | 149–162 µs |
| Yocto RT | 14.3–14.6 ms | 99.3–110 µs |

![Under load, only the two priority-assigned Yocto configurations reduced the maximum ROS 2 timer period deviation below the 1 ms control period.](/img/robotics/ros/ros2-yocto-rt-timer-jitter-max.png)
*<a id="fig-3-1"></a>Figure 3-1: Maximum ROS 2 timer period deviation (under load, excluding the first period)*

Without priority, even Yocto RT with PREEMPT_RT was in the 14 ms range.
Processes without assigned priority share CPU time with load processes even under PREEMPT_RT.

The only configurations that stayed below 1 ms with priority assigned were the two Yocto configurations using PREEMPT and PREEMPT_RT kernels.
In addition to the two Ubuntu runs in the table, I measured two more times after separate boots and obtained 2,366 µs and 255 µs.
Three out of four runs were in the 2 ms range.
However, the 2 ms values were rare outliers, and most period deviations were much smaller ([Table 3-2](#tbl-3-2)).
The mean deviation was 6.7 µs even on Ubuntu.
In the two Ubuntu runs in the table, periods exceeding 1 ms occurred only two to three times per measurement run (five minutes, approximately 300,000 periods).
There was not a single such period on Yocto.

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-2"></a>Table 3-2: Mean, median, and maximum ROS 2 timer period deviation with priority and load (excluding the first period)</em>

| OS | Mean deviation | Median deviation | Maximum deviation ([Table 3-1](#tbl-3-1)) |
|---|---|---|---|
| Ubuntu | 6.7 µs | 2.8 µs | 2.1–2.3 ms |
| Standard Yocto | 2.1 µs | 1.6 µs | 149–162 µs |
| Yocto RT | 1.9 µs | 1.3 µs | 99.3–110 µs |

Deviation was counted by the magnitude of the difference from 1 ms, whether the period was shorter or longer than 1 ms.
Means and medians were calculated from approximately 600,000–900,000 periods combined across two to three measurement runs.

### 3.2 Ubuntu's Roughly 9 ms Wake-Up Latency Was Caused by `madvise` in the Load

Even with priority assigned, Ubuntu's maximum kernel wake-up latency was 9.36–9.54 ms, 15–35 times that of standard Yocto (273–622 µs, [Table 3-3](#tbl-3-3)).
A system call is the interface through which a process requests processing from the kernel.
`madvise` is a system call for informing the kernel how memory will be used, and the load command `stress-ng --vm` [calls it repeatedly](https://raw.githubusercontent.com/ColinIanKing/stress-ng/V0.17.06/stress-vm.c).
Even if the calling process has no priority, the CPU runs inside the kernel while processing the call.

When I captured a trace, the non-priority `stress-ng` remained in `madvise` processing for approximately 9 ms, while the priority-80 `cyclictest` waited despite having been awakened ([Figure 3-2](#fig-3-2)).

![When non-priority stress-ng calls madvise, the CPU continues madvise processing inside the kernel. Even if the timer deadline arrives during that processing and priority-80 cyclictest is awakened, it cannot run until madvise releases the CPU, resulting in wake-up latency of approximately 9 ms.](/img/robotics/ros/ros2-yocto-rt-diagram-madvise.png)
*<a id="fig-3-2"></a>Figure 3-2: Illustration of madvise processing making cyclictest wait on Ubuntu (trace observations drawn on a single CPU; lengths are not measured values)*

Ubuntu's kernel uses PREEMPT_VOLUNTARY, which switches only at designated points inside the kernel.
The function where processing remained for a long time in the trace was `swapin_walk_pmd_entry` inside `madvise`.
In mainline Linux 6.1's [`mm/madvise.c`](https://raw.githubusercontent.com/torvalds/linux/v6.1/mm/madvise.c), this function has no preemption point (`cond_resched`).
I did not inspect the kernel source for ROCK 5C.

I changed only the type of load and measured alternately during the same boot ([Figure 3-3](#fig-3-3)).

![On Ubuntu, stopping madvise in the load reduced maximum kernel wake-up latency from 9.3–10.5 ms to below 1 ms.](/img/robotics/ros/ros2-yocto-rt-fig-ubuntu-madvise.png)
*<a id="fig-3-3"></a>Figure 3-3: Maximum kernel wake-up latency on Ubuntu with priority and load. The original load, `--no-madvise`, and no `--vm` were each measured twice alternately during the same boot. This was a separate boot from the three-OS comparison (9.36–9.54 ms).*

Simply stopping `madvise` reduced the maximum wake-up latency to below 1 ms.

However, it has not been confirmed whether Ubuntu's 2 ms ROS 2 timer deviations were caused by `madvise`.
The two runs with `madvise` disabled showed 396 µs and 397 µs, but there was also a 255 µs run when it was not disabled.
In addition, the latency captured by tracing occurred on Cortex-A55 CPU0–3, not on CPU4 where the ROS 2 timer was measured.
Whether a PREEMPT_VOLUNTARY kernel is sufficient depends on whether the load or application calls system calls that remain inside the kernel for a long time.

### 3.3 Differences from the RT Kernel Did Not Appear in ROS 2 Communication

Comparing standard Yocto and Yocto RT with priority assigned, the only metrics whose ranges did not overlap across two to three measurements were kernel wake-up latency and ROS 2 timer deviation ([Table 3-3](#tbl-3-3)).

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-3"></a>Table 3-3: Maximum values with priority and load</em>

| Metric | Standard Yocto | Yocto RT |
|---|---|---|
| Kernel wake-up latency | 273–622 µs | 42–54 µs |
| ROS 2 timer period deviation | 149–162 µs | 99.3–110 µs |
| ROS 2 message latency | 372–679 µs | 302–403 µs |
| Pulse response through ROS 2 (excluding the first event) | 553–584 µs | 503–589 µs |

The lower two metrics, which pass through ROS 2 communication, had overlapping ranges (although the upper bound for message latency was lower for Yocto RT).
Message latency was measured without `mlockall`, but the ranges also overlapped for pulse response, which was measured with `mlockall`.
Note that standard Yocto and Yocto RT were measured after separate boots.
Their kernel configurations also differ in ways other than PREEMPT_RT (for example, THP, which automatically uses large pages, is disabled on Yocto RT).
Therefore, not all differences can be attributed to PREEMPT_RT.
The reason why the maximum values overlapped has not been confirmed, because the breakdown of the single response that became the maximum was not investigated.

For reference, I divided a ROS 2 response on Yocto RT into intervals using traces.
Communication between the two nodes was transferred through shared memory by DDS (Fast DDS in this article).
On the receiving side, the thread that first checks shared memory is awakened and processes the data, after which the output-node callback thread is awakened and executed.
At the median, the combined wait time was 32 µs ([Figure 3-4](#fig-3-4)).
The breakdown was 16 µs from the interrupt until the input-side node ran, plus 3 µs and 13 µs from awakening until the shared-memory-checking thread and callback thread began to run.
The remaining approximately 180 µs was CPU processing time.

![Of the steady-state latency of a response through ROS 2, a combined 32 µs is waiting time due to interrupts or waiting after awakening, while the remaining combined 180 µs is CPU processing time.](/img/robotics/ros/ros2-yocto-rt-ros-response-breakdown.png)
*<a id="fig-3-4"></a>Figure 3-4: Breakdown of steady-state response latency through ROS 2 (Yocto RT, with priority and load; median of each interval)*

Because PREEMPT_RT reduces waiting time, I believe that the portion that RT can reduce is originally small in ROS 2 communication.

### 3.4 Even with CPU Isolation, ROS 2 Timer Deviation Remained in the 100 µs Range

On Yocto RT, I isolated CPU6 and CPU7 using boot parameters and concentrated the load on CPU0–5.
For isolation, I used settings that prevent ordinary tasks from being placed there (`isolcpus`) and prevent interrupts from being assigned there (`irqaffinity`).
In [Figure 3-5](#fig-3-5), measurement programs were placed on CPU6 and CPU7, and the following three configurations were compared.

- Apply load to all CPUs.
- Concentrate only the load on CPU0–5.
- Concentrate the load on CPU0–5 and isolate CPU6 and CPU7.

![Maximum kernel wake-up latency on CPU6 and CPU7 dropped to 5 µs with isolation, and the maximum pulse response through ROS 2 excluding the first event was reduced both when load was concentrated on CPU0–5 and when CPUs were isolated.](/img/robotics/ros/ros2-yocto-rt-fig-isolation.png)
*<a id="fig-3-5"></a>Figure 3-5: Comparison of CPU isolation (Yocto RT, with priority and load; measurements on CPU6 and CPU7)*

Maximum kernel wake-up latency on CPU6 and CPU7 dropped from 23–24 µs when load was applied to all CPUs to 5 µs.
The maximum response through ROS 2, excluding the first event, also became 244–273 µs.
Because 5 µs is the maximum only for CPU6 and CPU7, it cannot be directly compared with the 42–54 µs in [Table 3-3](#tbl-3-3), which is the maximum across all eight CPUs.
On the other hand, maximum ROS 2 timer deviation was 142–166 µs, meaning that deviation in the 100 µs range remained even though wake-up latency became 5 µs.
The ROS 2 timer was not measured on CPU6 in the non-isolated configuration, so isolation cannot be compared before and after.
The 99.3–110 µs in [Table 3-3](#tbl-3-3), without isolation, was measured on CPU4 after a separate boot.
The reason it was larger than that has not been confirmed because both the boot and CPU differed.
At minimum, isolation alone did not reduce deviation to the 5 µs wake-up latency level.

The measured node had 15 threads, all running on a single CPU (CPU6) with the same priority, including DDS threads ([Figure 4-1](#fig-4-1)(a)).
Threads with the same priority do not preempt one another, so I believe that callbacks wait while DDS threads are running even with CPU isolation (this was not confirmed through tracing).
In an actual system, only the thread executing the control callback would be assigned a high priority.

### 3.5 Millisecond-Scale Outliers Appeared When There Was No Load

A surprising result was that larger latency occurred on Yocto RT when no load was applied.
Maximum wake-up latency was 2,105–5,925 µs without load, compared with 42–54 µs with load.

In principle, a priority-80 thread should immediately displace non-priority tasks at its timer deadline.
To investigate the cause, I ran `rtla timerlat` under the same no-load condition and captured traces.
The result showed that a non-priority `systemd` process (the main process or one of its child processes) continued running even though the priority-80 `timerlat` thread had been awakened and was runnable ([the upper part of Figure 3-6](#fig-3-6)).

A suspected cause is a mechanism in the kernel scheduler called the fair server.
The fair server reserves time per CPU for non-priority tasks to run, even if priority-assigned tasks continuously use the CPU (50 ms out of every second per CPU in Yocto kernel 6.18).
When this time was set to zero on all CPUs, the outliers disappeared: maximum kernel wake-up latency became 30–33 µs, and the maximum for the `timerlat` thread became 27–34 µs ([the lower part of Figure 3-6](#fig-3-6)).
This matches the observation if `systemd` ran during the time reserved by the fair server and made the priority-80 thread wait.
However, this mechanism is only an inference.
The fair server is designed to operate when non-priority tasks are unable to use the CPU for an extended period of time (starvation).
I cannot explain why `systemd` continued running ahead of the priority-80 thread under no load, when the CPU was almost idle.

![With the default configuration, even after the timerlat thread is awakened, non-priority systemd continues running during time reserved by the fair server, and the timerlat thread waits until systemd finishes. When the fair server is set to zero, the timerlat thread immediately displaces systemd and runs at the timer deadline.](/img/robotics/ros/ros2-yocto-rt-diagram-fair-server.png)
*<a id="fig-3-6"></a>Figure 3-6: Illustration of systemd making the timerlat thread wait when there is no load on Yocto RT (trace observations drawn on a single CPU; lengths are not measured values)*

:::info
Setting the fair server to zero may prevent non-priority tasks from running when priority-assigned tasks consume all CPU time.
With this kernel configuration (without `CONFIG_RT_GROUP_SCHED`), previous RT throttling (`sched_rt_runtime_us`) does not operate, and the fair server serves as its replacement.
Before using it, you need to confirm that priority-assigned tasks are designed not to continuously consume CPU time.
:::

### 3.6 On Yocto RT, Only the First Response Took 1.1–2.1 ms

For responses through ROS 2 on Yocto RT, only the first event in every run took 1.1–2.1 ms, regardless of whether load was applied or CPUs were isolated.
From the second event onward, the time was below 1 ms.
The first event was also slower on standard Yocto, but took 374–635 µs.

Tracing showed that, in the first `publish()`, processing to allocate and fill with zeros approximately 2 MiB of memory (513 pages of 4 KiB each) continued for approximately 1.0 ms ([the upper part of Figure 3-7](#fig-3-7)).
In the trace, immediately after a system call reserved a 128 MiB region and made 2 MiB of it (512 pages) readable and writable, allocation of 4 KiB pages occurred 513 times.
This processing did not occur from the second event onward.

I believe this processing occurred through the combination of glibc arenas and `mlockall`.
The C standard library glibc has regions from which it allocates memory with `malloc`; these are called arenas.
New arenas are created when more threads make them necessary.
Inside ROS 2's `publish()`, ROS 2 libraries and DDS may also allocate memory using `malloc`.

Meanwhile, `mlockall` is a function that locks a process's memory into physical memory, and it was used to reduce latency.
The measured node calls it with `MCL_FUTURE`.
With `MCL_FUTURE`, physical memory is allocated at that time even for memory regions that the process makes available later.
Working regions not associated with files, such as heaps, are filled with zeros when allocated.

My inference is that a new arena was created in the first `publish()`, and because of `mlockall`, its region was immediately allocated and filled with zeros.
I did not trace down to the internal glibc functions, nor did I measure without `mlockall`, so this has not been confirmed.
The reason the first event was shorter on standard Yocto is also unknown, because traces were not collected on standard Yocto (kernel configuration differences may also be involved).

When arenas were limited to one using the `MALLOC_ARENA_MAX=1` environment variable, the existing arena created at startup was used and no new arena was created.
The first event became 207–252 µs without load and 283–299 µs with load, consistent with the inference ([the lower part of Figure 3-7](#fig-3-7)).
However, because all threads contend for a single arena, waiting for `malloc` may increase.

![With the default configuration, only the first response includes approximately 1.0 ms of processing inside publish() to allocate and fill 2 MiB of memory with zeros, resulting in 1.1–2.1 ms. This processing does not occur from the second response onward. With MALLOC_ARENA_MAX=1, the first response also has no such processing and becomes 207–252 µs without load and 283–299 µs with load.](/img/robotics/ros/ros2-yocto-rt-diagram-arena.png)
*<a id="fig-3-7"></a>Figure 3-7: Illustration of only the first response becoming slow in responses through ROS 2 on Yocto RT (lengths are not measured values)*

If this inference is correct, `mlockall`, which was used to avoid pauses during execution, added latency to the first event.
The added delay was due to allocating physical memory for a new arena all at once at that point.

## 4. Summary

Here is the answer to the initial question.
On ROCK 5C Ubuntu Server, when under load, there were runs where the maximum ROS 2 timer deviation reached the 2 ms range even with priorities assigned.
It does not meet the criterion of remaining below 1 ms.
When built with Yocto, even the standard kernel had a maximum of 149–162 µs, meeting the criterion.

I believe this difference is due more to the kernel preemption model than to the OS type.
As seen in section 3.2, Ubuntu's roughly 9 ms kernel wake-up latency is thought to have occurred because the PREEMPT_VOLUNTARY kernel did not switch while `madvise` processing remained inside the kernel.
However, it has not been confirmed whether Ubuntu's 2 ms ROS 2 timer deviations were caused by this.
Kernel versions also differed between 6.1 and 6.18, so not all differences can be attributed to the model.
I expect that results would change on Ubuntu if the kernel were replaced with one using a different preemption model, but I have not yet tried this in the article.

However, the 1 ms criterion was defined by this article.
The actual configuration should be selected based on the requirements of the system being built.
For example, if the requirement is “I want an arm to move along a specified trajectory,” first analyze that requirement.
Then define the control period, allowable period deviation, and other processing running on the same board as requirements that can be measured and verified.
The configuration should be selected afterward.
Once an allowable value is determined, candidate configurations can be selected from [Table 4-1](#tbl-4-1).

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-4-1"></a>Table 4-1: Configurations that can be selected for different allowable ROS 2 timer deviations (with priority assigned and the load used in this article)</em>

| Allowable deviation (guideline) | Available configurations | Observed maximum ([Table 3-1](#tbl-3-1)) |
|---|---|---|
| Several ms | Ubuntu (PREEMPT_VOLUNTARY), standard Yocto (PREEMPT), Yocto RT (PREEMPT_RT) | 2.1–2.3 ms on Ubuntu |
| Several hundred µs (below 1 ms) | Standard Yocto (PREEMPT), Yocto RT (PREEMPT_RT) | 149–162 µs on standard Yocto; 99.3–110 µs on Yocto RT |
| Around 100 µs | None of the configurations in this article | 110 µs was observed even on Yocto RT |

The maximum values in the table are observations obtained by applying one type of `stress-ng` load to one ROCK 5C and measuring callbacks that perform almost no processing for five minutes at a time.
Longer test durations or different loads and processing may produce even larger values.
You must select a configuration with margin relative to the allowable value and remeasure under your own system's load.

This table is a guideline for cases where occasional deviations beyond the allowable value can be handled, for example by stopping safely.
If even a one-cycle delay is not allowed, consider moving outside Linux as described below.

Each means of reducing latency has trade-offs.
Development effort and maintenance are also requirements, so select while considering both ([Table 4-2](#tbl-4-2)).

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-4-2"></a>Table 4-2: Methods of reducing latency and their trade-offs (for ROCK 5C)</em>

| Method | Benefits | Trade-offs and limitations |
|---|---|---|
| <span style="white-space: nowrap">Build with Yocto (PREEMPT)</span> | Compared with Ubuntu's standard kernel (PREEMPT_VOLUNTARY), maximum deviation is below 1 ms (149–162 µs).<br>Adding one kernel configuration allows switching to PREEMPT_RT.<br>Kernel updates can continue to be incorporated (ubuntu-rockchip's latest version is from 2024-09). | ROS 2 cannot be easily installed using apt.<br>The initial build takes several hours.<br>You must build and update the kernel yourself. |
| <span style="white-space: nowrap">Use PREEMPT_RT</span> | Kernel wake-up latency is 42–54 µs compared with standard Yocto's 273–622 µs.<br>Maximum ROS 2 timer deviation is approximately 50 µs smaller. | ROS 2 communication latency ranges overlap. |
| <span style="white-space: nowrap">Isolate CPUs</span> | Wake-up latency on CPU6 and CPU7 is 5 µs.<br>Response through ROS 2, excluding the first event, is 244–273 µs. | The two isolated CPUs cannot be used for other processing.<br>ROS 2 timer deviation of 142–166 µs remained (the configuration in section 3.4). |
| <span style="white-space: nowrap">Set the fair server to zero</span> | No-load outliers disappear (30–33 µs). | Non-priority tasks may become unable to run. |
| <span style="white-space: nowrap">`mlockall`</span> | Locks memory so execution does not pause due to page allocation. | Estimated to add approximately 1 ms latency to the first response on Yocto RT. |
| <span style="white-space: nowrap">`MALLOC_ARENA_MAX=1`</span> | The first response becomes 207–299 µs (Yocto RT). | All threads contend for one arena, potentially increasing waiting for `malloc`. |

The maximum values measured here do not guarantee upper bounds.
Furthermore, the following three latency sources whose causes were investigated were all outside the control processing I wrote myself, and were unknown until they were investigated.

- Ubuntu's standard kernel (PREEMPT_VOLUNTARY): `madvise` called by the load
- Yocto RT without load: a kernel mechanism for running non-priority tasks (presumed to be the fair server)
- The first response on Yocto RT: processing to allocate and fill memory with zeros (presumed to be caused by glibc arenas and `mlockall`)

Because first-response latency occurs only on the first event, I believe it can be avoided by sending once before beginning control.
This can be avoided only when the message size and communication peer do not change.
Variable-length messages or nodes added later, such as `ros2 topic echo`, may cause memory allocation during execution as well.

It is possible to verify the maximum through long-duration testing on Linux.
However, even if you accept the verification cost this entails, I believe it is extremely difficult in practice to exhaustively identify all latency causes and guarantee an upper bound in advance.
To further reduce latency while staying on Linux, separate the control loop into a dedicated thread detached from the ROS 2 Executor (the architecture of `ros2_control` is similar to this).
Give only that thread high priority and an isolated CPU, and design it not to allocate memory during execution ([ROS 2 documentation](https://docs.ros.org/en/jazzy/Tutorials/Demos/Real-Time-Programming.html)).
[Figure 4-1](#fig-4-1) shows the difference between the configuration measured in section 3.4 and this design.

![On the left is the configuration measured in section 3.4, where 15 threads, including the Executor thread that executes callbacks and DDS threads, all have the same FIFO 80 priority and are on isolated CPU6. Because threads with the same priority do not preempt one another, it was inferred that callbacks wait while DDS threads run. On the right is a design for reducing latency while staying on Linux: the control loop is separated from the Executor into a dedicated thread placed on an isolated CPU, while Executor and DDS threads are placed at lower priority on other CPUs, with target values and sensor values exchanged between threads.](/img/robotics/ros/ros2-yocto-rt-diagram-thread-layout.png)
*<a id="fig-4-1"></a>Figure 4-1: The configuration measured in section 3.4 and a design for reducing latency while staying on Linux (the design on the right was not tested in this article)*

If guaranteeing an upper bound on latency is a requirement and even a one-cycle delay is unacceptable, I recommend moving the entire control loop out of Linux.
Close the loop from sensor reading to motor output within an RTOS or bare-metal microcontroller.
With a simple microcontroller where cache and bus contention are limited, and where you control the executing processes and interrupts yourself, it becomes easier to estimate worst-case latency not only from measured values but also through calculation.

However, moving to a microcontroller does not automatically provide a guarantee.
Estimating and verifying on actual hardware is still necessary even with an RTOS or bare metal, including DMA and CPU bus contention, interrupt-disabled sections, and interrupt nesting.
If a one-cycle delay could lead to an accident, separate mechanisms for stopping are also required, such as watchdogs or circuits that cut motor output.

Use ROS 2 for higher-level processing, and exchange slower-period data such as target values with the microcontroller through [micro-ROS](https://micro.ros.org/), serial communication, CAN communication, and so on.
If commands are sent through communication every 1 ms, communication latency is added, so the premise is that the entire loop—including trajectory interpolation, if required—should be placed on the microcontroller.
In return, the development and maintenance of microcontroller software, communication design, and mechanisms to stop when communication is lost all increase.
Even on the microcontroller, lower the priority of communication reception processing below that of the control loop so that it does not delay the loop.

The method of sending once before the first response, the design for reducing latency while staying on Linux, and the configuration that moves the loop to a microcontroller were not tested in this article.

In later articles, I plan to summarize the procedure for putting ROS 2 Jazzy and a PREEMPT_RT kernel on Yocto for ROCK 5C, as well as details of the measurement methods.
