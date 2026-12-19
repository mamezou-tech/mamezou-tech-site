---
title: 在 ROCK 5C 的 Ubuntu 和 Yocto 三种内核上测量 ROS 2 的 1ms 周期控制后发现的 6 件事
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

本文是 [is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/) 的第 18 天文章。

首次投稿。

:::alert
本文使用的 ROCK 5C 是从海外进口的产品，其 Wi-Fi 和 Bluetooth 无线模块没有技适（技术标准符合证明）标志。
在日本国内从没有技适标志的无线设备发射电波，可能会违反《电波法》。
本文在禁用无线功能后进行了验证。
:::

## TL;DR

**主要结果**

- 在 ROCK 5C 的 Ubuntu（内核 6.1、PREEMPT_VOLUNTARY）上，施加负载后，即使设置优先级，ROS 2 定时器周期偏差的最大值有时也会达到 2ms 级别。
  不满足本文的标准（最大偏差小于 1ms）。
- 使用 Yocto（内核 6.18）构建并设置优先级后，即使施加负载，偏差最大值在标准内核（PREEMPT）上为 149～162µs，在 PREEMPT_RT 内核上为 99.3～110µs。

**有趣的发现**

- 即使是 PREEMPT_RT，不设置优先级也会出现 ms 级偏差。
- Ubuntu 内核中 9ms 级别的唤醒延迟，是由负载 `stress-ng` 调用的 madvise 引起的。
- PREEMPT_RT 带来的差异没有体现在 ROS 2 通信延迟上。
- 隔离 CPU 后，该 CPU 的唤醒延迟降低至 5µs，但 ROS 2 定时器偏差仍有 142～166µs（DDS 线程也在相同 CPU、相同优先级下运行时）。
- 在 Yocto RT 中，反而不施加负载时，内核唤醒延迟有时会出现 ms 级的异常值。
- 在 Yocto RT 中，只有通过 ROS 2 的第一次响应耗时 1.1～2.1ms（推测与固定内存的 `mlockall` 有关）。

**笔者的观点**

- 我认为偏差的差异更多是由内核差异（抢占方式与版本）而不是 OS 种类造成的。
  尚未尝试在保持 Ubuntu 不变的情况下替换内核。
- 如果需求是保证延迟上限，建议将控制循环移出 Linux，运行在 RTOS 或裸机环境中。

## 1. 引言

本文面向在 Ubuntu 上使用 ROS 2 且关注控制周期偏差的人，以及需要决定是使用 Ubuntu 标准内核，还是构建采用不同抢占方式的内核（如 PREEMPT_RT）的人。
前提知识是 Linux 命令操作和 ROS 2 的基础知识（节点、话题、定时器）。

如果使用 ROS 2，多数情况下会选择 Ubuntu Server。
在 ROS 2 Jazzy 的 Tier 1 OS 中，能通过 apt 安装的只有 Ubuntu 24.04（[REP 2000](https://www.ros.org/reps/rep-2000.html)）。
于是产生了以下问题：

“在 Ubuntu Server 上以 1ms 周期运行 ROS 2 节点时，最大偏差会是多少？”

本文以设置优先级时 ROS 2 定时器周期的最大偏差是否低于 1ms 作为判定标准。
偏差是相邻两次回调之间的间隔与规定周期 1ms 之差的绝对值。
[图 1-1](#fig-1-1) 展示了 1ms 周期控制的流程，以及本文测量为偏差的范围。

![在 1ms 周期控制中，每个周期的唤醒偏差，以及输入、运算、输出处理会共同占用 1ms 的时间窗口；在偏差较大的周期中，剩余等待时间会缩短。本文测量节点会在回调中记录时间，将相邻两次回调间隔与 1ms 的差作为偏差进行测量](/img/robotics/ros/ros2-yocto-rt-period-timeline.png)
*<a id="fig-1-1"></a>图 1-1　1ms 周期控制的流程，以及本文测量为定时器偏差的范围（数值并非实测值）*

本文介绍测量三种 OS 得到的主要结果，以及在测量过程中发现的六件事。
Yocto 镜像的构建方法和测量条件的细节计划在后续文章中整理。

下表汇总了本文中出现的 Linux 和 ROS 2 术语。

| 术语 | 含义 |
|---|---|
| <span style="white-space: nowrap">DDS</span> | ROS 2 用于节点间通信的机制（本文使用默认的 Fast DDS）。<br>在节点进程中运行多个通信线程。 |
| <span style="white-space: nowrap">Yocto</span> | 从源代码构建面向嵌入式设备的 Linux 镜像的机制。 |
| <span style="white-space: nowrap">用户空间</span> | 应用程序（如 ROS 2 节点）运行的区域。<br>与内核运行的区域（内核空间）分离。 |
| <span style="white-space: nowrap">系统调用</span> | 用户空间进程请求内核处理的入口。 |
| <span style="white-space: nowrap">抢占</span> | 中途暂停正在运行的任务，切换到高优先级任务。 |
| <span style="white-space: nowrap">PREEMPT_RT</span> | 让几乎所有内核处理都可以被中断的内核配置。 |
| <span style="white-space: nowrap">SCHED_FIFO</span> | 优先运行高优先级任务的调度方式。<br>本文“有优先级”时使用。 |
| <span style="white-space: nowrap">SCHED_OTHER</span> | Linux 默认的调度方式。<br>任务之间共享 CPU 时间。<br>本文“无优先级”时使用。 |
| <span style="white-space: nowrap">唤醒延迟</span> | 从定时器时刻到等待中的任务实际开始运行之间的时间。 |
| <span style="white-space: nowrap">cyclictest</span> | 用于测量唤醒延迟的常用工具。 |
| <span style="white-space: nowrap">timerlat</span> | 通过内核定时器唤醒具有优先级的线程，并测量唤醒延迟的工具（`rtla timerlat`）。 |
| <span style="white-space: nowrap">跟踪</span> | 带时间戳记录内核中发生的事件（任务切换、函数调用等）。 |
| <span style="white-space: nowrap">页</span> | 内核管理内存的单位。<br>在本文环境中，1 页为 4KiB。 |
| <span style="white-space: nowrap">madvise</span> | 向内核传达内存使用方式的系统调用。 |
| <span style="white-space: nowrap">mlockall</span> | 将进程内存固定在物理内存中的函数。 |
| <span style="white-space: nowrap">CPU 隔离</span> | 不将日常任务和中断分配到特定 CPU 上。 |
| <span style="white-space: nowrap">fair server</span> | 即使有优先级的任务持续使用 CPU，也会为无优先级任务预留可运行时间的内核机制。 |
| <span style="white-space: nowrap">glibc 与 arena</span> | glibc 是 C 语言标准库。<br>arena 是 glibc 通过 `malloc` 分配内存的来源区域。 |

## 2. 测量方法

### 2.1 比较的三种 OS

我在 AliExpress 的双十一促销期间购买了 Radxa 的 [ROCK 5C](https://docs.radxa.com/en/rock5/rock5c)（SoC 为 Rockchip RK3588S，内存 4GB）（[图 2-1](#fig-2-1)）。

![购买的 ROCK 5C](/img/robotics/ros/ros2-yocto-rt-rock5c-board.jpg)
*<a id="fig-2-1"></a>图 2-1　购买的 ROCK 5C（4GB 版本）*

然而，Radxa 的[官方 OS](https://docs.radxa.com/en/rock5/rock5c/download)中没有 Ubuntu，能用的只有社区维护的 [ubuntu-rockchip](https://github.com/Joshua-Riek/ubuntu-rockchip)。
（这可麻烦了……）
这个镜像没有通过软件包安装 PREEMPT_RT 内核的方式，项目也已于 2026-04-29 归档。
内核更新也止于通过 [PPA](https://launchpad.net/~jjriek/+archive/ubuntu/rockchip) 在 2024-09-29 发布的 `6.1.0-1026`（于 2026-12-03 确认）。
也可以在保持 Ubuntu 的情况下自行构建并替换内核，但本文尚未尝试。

因此，作为对比对象，我使用 [Yocto](https://www.yoctoproject.org/) 构建了标准内核和 PREEMPT_RT 内核的镜像。
Yocto 包括内核在内都从源代码构建镜像，首次构建需要数小时，但也可以自行引入内核更新。
Yocto RT 是在 Yocto 标准内核配置中添加 `CONFIG_PREEMPT_RT=y` 构建的。
因此，像 THP（内核自动使用大页的机制）这样无法与 PREEMPT_RT 共存的配置会被自动移除。
三种 OS 的内核差异如[表 2-1](#tbl-2-1)所示。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-1"></a>表 2-1　比较的三种 OS 的内核</em>

| OS | 内核 | 抢占方式 |
|---|---|---|
| Ubuntu | ubuntu-rockchip v2.4.0（Ubuntu 24.04 Server）的<br>`6.1.0-1025-rockchip` | PREEMPT_VOLUNTARY |
| Yocto 标准 | Yocto Wrynose 的<br>`linux-yocto` 6.18.52 | PREEMPT |
| Yocto RT | 同上 | PREEMPT_RT |

抢占方式是用于设置可以中途停止内核处理并切换至高优先级任务的范围。
PREEMPT_VOLUNTARY 只在指定位置切换；PREEMPT 在持有自旋锁等临界区之外切换。
PREEMPT_RT 则进一步将许多自旋锁替换为可中断的锁，并将中断处理线程化，以扩大可切换的范围（[`Kconfig.preempt`](https://raw.githubusercontent.com/torvalds/linux/v6.18/kernel/Kconfig.preempt)）。

ROS 2 和 DDS 在三种 OS 中使用了相同版本（[表 2-2](#tbl-2-2)）。
DDS 使用 ROS 2 Jazzy 默认的 Fast DDS。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-2"></a>表 2-2　三种 OS 共用的 ROS 2 与 DDS</em>

| 软件 | 版本 |
|---|---|
| ROS 2 | Jazzy |
| DDS | Fast DDS 2.14.7 |

### 2.2 测量的四项指标

测量的指标如下四项。
编号与[图 2-2](#fig-2-2)中的编号一致。

| 指标 | 测量方法 |
|---|---|
| <span style="white-space: nowrap">1. 内核唤醒延迟</span> | 使用 [`cyclictest`](https://git.kernel.org/pub/scm/utils/rt-tests/rt-tests.git/)，在全部 8 个 CPU 上各放置 1 个线程。 |
| <span style="white-space: nowrap">2. ROS 2 定时器周期偏差</span> | 使用自制的、拥有 1ms 周期定时器的节点，在板卡上记录回调时间。 |
| <span style="white-space: nowrap">3. ROS 2 消息延迟</span> | 使用 [`performance_test`](https://gitlab.com/ApexAI/performance_test)，每秒向另一个进程发送 1,000 次 1KiB 消息。 |
| <span style="white-space: nowrap">4. 对脉冲的响应</span> | 从 Arduino 兼容设备向 GPIO 输入脉冲，经由两个 ROS 2 节点后，从另一个 GPIO 输出响应。 |

四项指标的测量起点和终点位于硬件、内核、用户空间中的位置各不相同。
内核唤醒延迟是从定时器中断到用户空间的 `cyclictest` 开始运行。
两项 ROS 2 指标在用户空间的节点内和节点间测量（定时器等待和节点间通信内部也会经过内核）。
对脉冲的响应则是从内核往返用户空间，直至输出到引脚的过程。

![用彩色箭头展示四项指标测量硬件、内核和用户空间中从何处到何处的范围。内核唤醒延迟从定时器中断到 cyclictest；ROS 2 定时器周期偏差为节点中相邻回调的间隔；ROS 2 消息延迟为从发送节点经 DDS 到接收节点；对脉冲的响应为从 GPIO 驱动记录输入到经响应程序往返并输出至引脚 40](/img/robotics/ros/ros2-yocto-rt-diagram-measure-layers.png)
*<a id="fig-2-2"></a>图 2-2　四项指标测量的范围*

### 2.3 优先级与负载条件

在以下条件组合下测量四项指标。

- **有优先级**：
  以 SCHED_FIFO 优先级 80 运行，并使用 `mlockall` 固定内存。
  SCHED_FIFO 会优先运行高优先级任务，同一优先级的任务之间不会相互中断。
  优先级设置在进程上；用于测量 ROS 2 的进程通过 `taskset` 固定到一个 CPU，因此 DDS 线程也以相同优先级使用相同 CPU。
  但是，在测量 ROS 2 消息延迟的 `performance_test` 中未使用 `mlockall`。
- **无优先级**：
  与 `ros2 run` 相同，使用 Linux 默认调度方式（SCHED_OTHER）。
- **有负载**：
  持续运行 `stress-ng --cpu 8 --cpu-method matrixprod --vm 2 --vm-bytes 512M --io 1`。
- **无负载**：
  不运行 `stress-ng`。

RK3588S 的 CPU0～3 是低功耗 Cortex-A55，CPU4～7 是高性能 Cortex-A76。
ROS 2 定时器节点放在 CPU4；使用两个节点的测量中，发送方（输入方）放在 CPU4，接收方（输出方）放在 CPU5。
CPU 频率固定，每个条件下每次测量 5 分钟，执行 2～3 次（在三种 OS 的比较中，所有指标的 Yocto 标准版执行 3 次，Ubuntu 和 Yocto RT 各执行 2 次）。
表中的值表示每个条件下，各次最大值中的最小值和最大值。
由于测量次数较少，范围不重叠仅可作为存在差异的参考，而不是经过统计验证的差异。

ROS 2 定时器的第一个周期，在刚开始测量后的仅一次中，有时会向短于 1ms 的方向出现较大偏差。
43 次测量中有 14 次的最大偏差出现在这一周期，且这 14 次全部偏向较短的一侧。
即使第一个周期比 1ms 长的测量中，偏差最大也只有 19µs。
由于希望比较持续运行期间的周期偏差，因此排除了第一个周期。
尚未确认偏向较短一侧的原因。

仅三种 OS 的比较就耗时约 16 小时，包含额外测量则约为 26 小时。
（真的花了非常多时间……）
测量的执行和汇总使用了生成式 AI Claude（Anthropic），数值已与原始数据核对。

## 3. 测量后发现的六件事

### 3.1 即使设置优先级，PREEMPT_VOLUNTARY 内核中仍有超过 1ms 的情况

有负载时 ROS 2 定时器周期偏差的最大值如[表 3-1](#tbl-3-1)和[图 3-1](#fig-3-1)所示。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-1"></a>表 3-1　有负载时 ROS 2 定时器周期偏差的最大值（不含第一个周期）</em>

| OS | 无优先级 | 有优先级 |
|---|---|---|
| Ubuntu | 18.6～19.4ms | 2.1～2.3ms |
| Yocto 标准 | 6.5～13.4ms | 149～162µs |
| Yocto RT | 14.3～14.6ms | 99.3～110µs |

![有负载时，只有设置了优先级的两个 Yocto 使 ROS 2 定时器周期偏差的最大值小于控制周期 1ms](/img/robotics/ros/ros2-yocto-rt-timer-jitter-max.png)
*<a id="fig-3-1"></a>图 3-1　ROS 2 定时器周期偏差的最大值（有负载，不含第一个周期）*

无优先级时，采用 PREEMPT_RT 的 Yocto RT 也是 14ms 级别。
即使在 PREEMPT_RT 中，无优先级进程也会与负载进程一样共享 CPU 时间。

设置优先级后低于 1ms 的，只有采用 PREEMPT 和 PREEMPT_RT 内核的两个 Yocto。
除表中的两次外，Ubuntu 还在另一次启动中测量了两次，结果为 2,366µs 和 255µs。
四次中有三次达到 2ms 级别。
但是，2ms 级别属于罕见异常值，绝大多数周期的偏差都小得多（[表 3-2](#tbl-3-2)）。
即使在 Ubuntu 上，平均偏差也只有 6.7µs。
在 Ubuntu 表中的两次测量中，偏差超过 1ms 的周期，每次测量（5 分钟、约 30 万周期）仅有 2～3 个周期。
Yocto 中则一个周期也没有。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-2"></a>表 3-2　有优先级、有负载时 ROS 2 定时器周期偏差的平均值、中位数和最大值（不含第一个周期）</em>

| OS | 偏差平均值 | 偏差中位数 | 偏差最大值（[表 3-1](#tbl-3-1)） |
|---|---|---|---|
| Ubuntu | 6.7µs | 2.8µs | 2.1～2.3ms |
| Yocto 标准 | 2.1µs | 1.6µs | 149～162µs |
| Yocto RT | 1.9µs | 1.3µs | 99.3～110µs |

无论周期短于还是长于 1ms，偏差都按其与 1ms 之差的大小计算。
平均值和中位数基于合并 2～3 次测量所得的约 60 万～90 万个周期计算。

### 3.2 Ubuntu 中 9ms 级别的唤醒延迟由负载的 madvise 引起

即使设置优先级，Ubuntu 内核的最大唤醒延迟仍为 9.36～9.54ms，是 Yocto 标准版（273～622µs，[表 3-3](#tbl-3-3)）的 15～35 倍。
系统调用是进程请求内核处理的入口。
madvise 是向内核传达内存使用方式的系统调用，负载中的 `stress-ng --vm` 会[反复调用它](https://raw.githubusercontent.com/ColinIanKing/stress-ng/V0.17.06/stress-vm.c)。
即使调用它的进程没有优先级，CPU 在处理期间仍会在内核中运行。

获取跟踪后发现，无优先级的 `stress-ng` 在 madvise 处理过程中停留约 9ms，而在此期间，优先级 80 的 `cyclictest` 虽已被唤醒，却仍在等待（[图 3-2](#fig-3-2)）。

![无优先级的 stress-ng 调用 madvise 后，CPU 会继续在内核中执行 madvise 处理。即使途中到达定时器时刻、优先级 80 的 cyclictest 被唤醒，在 madvise 归还 CPU 之前也无法运行，从而产生约 9ms 的唤醒延迟](/img/robotics/ros/ros2-yocto-rt-diagram-madvise.png)
*<a id="fig-3-2"></a>图 3-2　Ubuntu 中 madvise 处理使 cyclictest 等待的示意图（将一次跟踪观察绘制在一个 CPU 上，长度并非实测值）*

Ubuntu 内核采用 PREEMPT_VOLUNTARY，只会在内核内预先指定的位置进行切换。
跟踪中长时间停留的处理是 madvise 内名为 `swapin_walk_pmd_entry` 的函数。
在 mainline Linux 6.1 的 [`mm/madvise.c`](https://raw.githubusercontent.com/torvalds/linux/v6.1/mm/madvise.c) 中，该函数没有切换位置（`cond_resched`）。
尚未查看 ROCK 5C 专用内核的源代码。

仅改变负载内容，在同一次启动中交替测量（[图 3-3](#fig-3-3)）。

![在 Ubuntu 中，停止负载的 madvise 后，内核唤醒延迟最大值从 9.3～10.5ms 降至 1ms 以下](/img/robotics/ros/ros2-yocto-rt-fig-ubuntu-madvise.png)
*<a id="fig-3-3"></a>图 3-3　Ubuntu、有优先级、有负载时内核唤醒延迟的最大值。<br>原始负载、`--no-madvise`、不含 `--vm`，在同一次启动中交替各测量两次。<br>与三种 OS 比较中的结果（9.36～9.54ms）属于不同的启动。*

仅停止 madvise，最大唤醒延迟就降至 1ms 以下。

不过，尚未确认 ROS 2 定时器 2ms 级别的偏差是否由 madvise 引起。
停止 madvise 的两次结果为 396µs 和 397µs，但未停止时也有 255µs 的一次。
此外，跟踪中捕获到延迟的是 Cortex-A55 的 CPU0～3，而不是测量 ROS 2 定时器的 CPU4。
PREEMPT_VOLUNTARY 内核是否足够，取决于负载和应用程序是否会调用长时间停留在内核中的系统调用。

### 3.3 RT 内核造成的差异没有体现在 ROS 2 通信中

比较有优先级的 Yocto 标准版与 Yocto RT 时，在 2～3 次测量中范围未重叠的指标，是内核唤醒延迟和 ROS 2 定时器偏差（[表 3-3](#tbl-3-3)）。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-3"></a>表 3-3　有优先级、有负载时的最大值</em>

| 指标 | Yocto 标准 | Yocto RT |
|---|---|---|
| 内核唤醒延迟 | 273～622µs | 42～54µs |
| ROS 2 定时器周期偏差 | 149～162µs | 99.3～110µs |
| ROS 2 消息延迟 | 372～679µs | 302～403µs |
| 经由 ROS 2 对脉冲的响应（不含第一个） | 553～584µs | 503～589µs |

经过 ROS 2 通信的下方两项，范围发生了重叠（消息延迟的上限则是 Yocto RT 较低）。
消息延迟是在未使用 `mlockall` 的情况下测量的，但即使是在使用 `mlockall` 测量的对脉冲响应中，范围也仍然重叠。
此外，Yocto 标准版和 Yocto RT 是在不同启动中测量的。
除 PREEMPT_RT 外，内核配置也存在其他差异（例如内核自动使用大页的 THP 在 Yocto RT 中无效）。
不能说所有差异都是由 PREEMPT_RT 导致的。
由于没有调查达到最大值的那一次响应的细节，因此也无法确认最大值重叠的原因。

作为参考，使用跟踪将 Yocto RT 经由 ROS 2 的响应划分为多个区间。
两个节点之间由 DDS（本文中为 Fast DDS）通过共享内存传递。
在接收端，首先是查看共享内存的线程被唤醒并处理，之后输出侧节点回调的线程被唤醒并执行。
中位数下，等待时间合计为 32µs（[图 3-4](#fig-3-4)）。
其构成是：从中断到输入侧节点运行的 16µs，以及查看共享内存的线程和回调线程被唤醒后到开始运行的 3µs 和 13µs。
剩余约 180µs 是在 CPU 上执行处理的时间。

![经由 ROS 2 的响应在稳定状态下的延迟中，从中断或唤醒到开始运行的等待合计为 32µs，剩余合计 180µs 为占用 CPU 进行处理的时间](/img/robotics/ros/ros2-yocto-rt-ros-response-breakdown.png)
*<a id="fig-3-4"></a>图 3-4　经由 ROS 2 的响应在稳定状态下的延迟构成（Yocto RT、有优先级、有负载时各区间的中位数）*

PREEMPT_RT 缩短的是等待部分，因此我认为在 ROS 2 通信中，原本能被 RT 缩短的部分就比较小。

### 3.4 即使隔离 CPU，ROS 2 定时器偏差仍有 100µs 级别

在 Yocto RT 中，通过启动参数隔离 CPU6、7，并将负载集中到 CPU0～5。
隔离使用了不放置日常任务的设置（`isolcpus`）以及不分配中断的设置（`irqaffinity`）。
在[图 3-5](#fig-3-5)中，将测量程序放在 CPU6、7，并比较了以下三种配置。

- 在全部 CPU 上施加负载。
- 仅将负载集中到 CPU0～5。
- 将负载集中到 CPU0～5，并隔离 CPU6、7。

![通过隔离，CPU6、7 的内核唤醒延迟最大值降至 5µs；经由 ROS 2 的响应中排除第一个后的最大值，在将负载集中到 CPU0～5 的配置和隔离配置中都降低了](/img/robotics/ros/ros2-yocto-rt-fig-isolation.png)
*<a id="fig-3-5"></a>图 3-5　CPU 隔离的比较（Yocto RT、有优先级、有负载，测量在 CPU6、7 上进行）*

CPU6、7 的内核唤醒延迟最大值，从在全部 CPU 上施加负载配置中的 23～24µs 降至 5µs。
经由 ROS 2 的响应（不含第一个）的最大值也变为 244～273µs。
5µs 是仅针对 CPU6、7 的最大值，因此无法直接与作为全部 8 个 CPU 最大值的[表 3-3](#tbl-3-3)中的 42～54µs 比较。
另一方面，ROS 2 定时器偏差最大值为 142～166µs，即使唤醒延迟为 5µs，仍残留 100µs 级别的偏差。
ROS 2 定时器在 CPU6 上未测量未隔离配置，因此无法比较隔离前后。
未隔离的[表 3-3](#tbl-3-3)中的 99.3～110µs，是另一次启动中在 CPU4 测得的值。
其为何更大，由于启动和 CPU 均不同，尚未确认。
至少，仅靠隔离无法使偏差降低到 5µs 的唤醒延迟水平。

测量节点有 15 个线程，包括 DDS 线程在内，全部以相同优先级运行在一个 CPU（CPU6）上（[图 4-1](#fig-4-1) 的 (a)）。
相同优先级的线程不会相互中断，因此我认为即使隔离后，回调在线程执行 DDS 时仍会等待（未通过跟踪确认）。
在实际系统中，应仅给控制回调线程设置高优先级。

### 3.5 无负载时出现了 ms 级异常值

令人意外的是，在 Yocto RT 中，不施加负载时反而出现了较大的延迟。
唤醒延迟最大值在有负载时为 42～54µs，而无负载时为 2,105～5,925µs。

优先级 80 的线程按理说应在定时器时刻抢占无优先级任务并立即运行。
为了调查原因，在相同的无负载条件下运行 `rtla timerlat` 并获取跟踪。
结果发现，优先级 80 的 `timerlat` 线程已经被唤醒并处于可运行状态，但无优先级的 `systemd`（主进程或其子进程）仍持续运行（[图 3-6](#fig-3-6) 上半部分）。

可疑的是内核调度器中的 fair server 机制。
即使有优先级的任务持续使用 CPU，fair server 也会为无优先级任务预留每个 CPU 上的可运行时间（在 Yocto 的内核 6.18 中，每 CPU 每秒 50ms）。
将全部 CPU 上的这个时间设为 0 后，异常值消失；内核唤醒延迟最大值变为 30～33µs，`timerlat` 线程最大值变为 27～34µs（[图 3-6](#fig-3-6) 下半部分）。
如果认为 `systemd` 使用 fair server 预留的时间运行，从而使优先级 80 的线程等待，则与观察结果相符。
但这只是推测。
fair server 的设计是在无优先级任务长时间无法使用 CPU（饥饿）时发挥作用。
在 CPU 几乎空闲的无负载状态下，尚无法解释为什么 `systemd` 会抢占优先级 80 的线程并持续运行。

![在默认设置中，timerlat 线程被唤醒后，无优先级的 systemd 仍会使用 fair server 预留的时间持续运行，timerlat 线程必须等待 systemd 完成。将 fair server 设为 0 后，timerlat 线程会在定时器时刻抢占 systemd 并立即运行](/img/robotics/ros/ros2-yocto-rt-diagram-fair-server.png)
*<a id="fig-3-6"></a>图 3-6　Yocto RT 中无负载时 systemd 使 timerlat 线程等待的示意图（将一次跟踪观察绘制在一个 CPU 上，长度并非实测值）*

:::info
将 fair server 设为 0 后，当有优先级的任务耗尽 CPU 时，无优先级任务可能无法运行。
在此内核配置中（没有 `CONFIG_RT_GROUP_SCHED`），此前的 RT 节流（`sched_rt_runtime_us`）不起作用，fair server 起到了替代作用。
使用前需要确认系统设计不会让有优先级的任务持续占用 CPU。
:::

### 3.6 在 Yocto RT 中只有第一次响应耗时 1.1～2.1ms

Yocto RT 经由 ROS 2 的响应，无论是否有负载、是否隔离，每次都只有第一个响应耗时 1.1～2.1ms。
从第二个开始均低于 1ms。
Yocto 标准版中第一个响应也较慢，但为 374～635µs。

获取跟踪后发现，在第一次 `publish()` 中，分配约 2MiB（以 4KiB 页计为 513 页）内存并填充为零的处理持续约 1.0ms（[图 3-7](#fig-3-7) 上半部分）。
跟踪显示，通过系统调用预留了 128MiB 区域；其中 2MiB（512 页）刚变为可读写后，发生了 513 次 4KiB 页分配。
从第二个开始不再发生此处理。

我认为该处理由 glibc 的 arena 和 `mlockall` 共同引起。
C 语言标准库 glibc 持有作为 `malloc` 分配内存来源的区域，称为 arena。
当线程增加并需要时，会创建新的 arena。
ROS 2 的 `publish()` 中，ROS 2 库和 DDS 有时也会通过 `malloc` 分配内存。

另一方面，`mlockall` 是为减少延迟而使用的、将进程内存固定在物理内存中的函数。
测量的节点在调用时附加了 `MCL_FUTURE`。
附加 `MCL_FUTURE` 后，即使是之后进程变得可用的内存区域，也会在当时分配物理内存。
不关联文件的工作区域（如堆）在分配时会填充为零。

推测是在第一次 `publish()` 时创建了新的 arena，并由于 `mlockall` 使该区域立即被分配和填充为零。
尚未追踪到 glibc 内部函数，也未进行移除 `mlockall` 的测量，因此尚未验证。
Yocto 标准版的第一个响应为何更短也尚不清楚，因为未对 Yocto 标准版获取跟踪（也可能是内核配置差异造成的）。

通过环境变量 `MALLOC_ARENA_MAX=1` 将 arena 限制为一个后，会使用启动时已有的 arena，而不再新建。
第一个响应在无负载时变为 207～252µs，有负载时变为 283～299µs，这与推测一致（[图 3-7](#fig-3-7) 下半部分）。
但是，所有线程都会争用一个 arena，因此 `malloc` 等待可能增加。

![在默认设置中，只有第一次响应包含在 publish() 中分配 2MiB 内存并填充为零的约 1.0ms 处理，因此耗时 1.1～2.1ms。从第二次开始没有此处理。使用 MALLOC_ARENA_MAX=1 时，第一次也没有此处理，无负载时为 207～252µs，有负载时为 283～299µs](/img/robotics/ros/ros2-yocto-rt-diagram-arena.png)
*<a id="fig-3-7"></a>图 3-7　Yocto RT 经由 ROS 2 的响应中，只有第一个响应变慢的示意图（长度并非实测值）*

如果推测正确，那么为了避免运行中停止而使用的 `mlockall`，反而会在第一次增加延迟。
增加的是当场集中分配新 arena 物理内存所需的延迟。

## 4. 总结

这是对开头问题的回答。
在 ROCK 5C 的 Ubuntu Server 上，施加负载后，即使设置优先级，ROS 2 定时器偏差最大值也有时会达到 2ms 级别。
不满足低于 1ms 的判定标准。
使用 Yocto 构建后，即使是标准内核，最大值也为 149～162µs，满足该标准。

我认为这个差异更多是由内核抢占方式而不是 OS 种类造成的。
如 3.2 所述，我认为 Ubuntu 内核中 9ms 级别的唤醒延迟，是因为在 madvise 处理停留在内核中期间，PREEMPT_VOLUNTARY 内核没有进行切换而产生的。
但是，尚未确认 ROS 2 定时器 2ms 级别的偏差是否由此导致。
此外，内核版本也分别为 6.1 和 6.18，因此不能说所有差异均由抢占方式导致。
预期即使在 Ubuntu 中替换为采用不同抢占方式的内核，结果也会改变，但本文尚未尝试。

不过，1ms 这个标准是本文自行设定的。
实际配置应根据所构建系统的需求选择。
例如，如果需求是“希望机械臂按照设定轨迹运动”，则应首先分析该需求。
随后，将控制周期、周期偏差容许值以及同一板卡上运行的其他处理，定义为可通过测量确认的（具有可验证性的）需求。
配置选择应在此之后进行。
如果容许值已确定，可以从[表 4-1](#tbl-4-1)中选择候选配置。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-4-1"></a>表 4-1　按 ROS 2 定时器偏差容许值可选择的配置（设置优先级，并施加本文负载时）</em>

| 偏差容许值（参考） | 可选配置 | 观测到的最大值（[表 3-1](#tbl-3-1)） |
|---|---|---|
| 数 ms | Ubuntu（PREEMPT_VOLUNTARY）、Yocto 标准（PREEMPT）、Yocto RT（PREEMPT_RT） | Ubuntu 为 2.1～2.3ms |
| 数百 µs（低于 1ms） | Yocto 标准（PREEMPT）、Yocto RT（PREEMPT_RT） | Yocto 标准为 149～162µs，Yocto RT 为 99.3～110µs |
| 约 100µs | 本文中没有此类配置 | 即使 Yocto RT 也观测到 110µs |

表中的最大值是在一台 ROCK 5C 上施加一种 `stress-ng` 负载，对几乎不执行处理的回调分别测量 5 分钟所得的观测值。
如果延长运行时间，或改变负载与处理内容，可能会出现更大的值。
需要为容许值预留余量选择配置，并在自身系统的负载下重新测量。

该表是在偶尔超过容许值时，仍可以通过安全停止等方式处理的情况下的参考。
如果连一个周期的延迟都不允许，则应如后文所述，考虑移出 Linux。

缩短延迟的手段各有相应代价。
构建工作量和维护也是需求的一部分，因此应同时考量两方面进行选择（[表 4-2](#tbl-4-2)）。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-4-2"></a>表 4-2　缩短延迟的手段及其代价（以 ROCK 5C 为例）</em>

| 手段 | 可获得的效果 | 代价与限制 |
|---|---|---|
| <span style="white-space: nowrap">使用 Yocto 构建（PREEMPT）</span> | 相比 Ubuntu 标准内核（PREEMPT_VOLUNTARY），最大偏差低于 1ms（149～162µs）。<br>只需添加一个内核配置即可切换至 PREEMPT_RT。<br>可以持续更新内核（ubuntu-rockchip 最后版本为 2024-09）。 | 无法方便地通过 apt 安装 ROS 2。<br>首次构建需要数小时。<br>需要自行构建和更新内核。 |
| <span style="white-space: nowrap">采用 PREEMPT_RT</span> | 相比 Yocto 标准版，内核唤醒延迟为 42～54µs<br>（Yocto 标准版为 273～622µs）。<br>ROS 2 定时器偏差最大值约小 50µs。 | ROS 2 通信延迟的范围发生重叠。 |
| <span style="white-space: nowrap">隔离 CPU</span> | CPU6、7 的唤醒延迟为 5µs。<br>经由 ROS 2 的响应（不含第一个）为 244～273µs。 | 隔离的两个 CPU 无法用于其他处理。<br>ROS 2 定时器偏差仍有 142～166µs（3.4 的配置）。 |
| <span style="white-space: nowrap">将 fair server 设为 0</span> | 无负载的异常值消失（30～33µs）。 | 无优先级任务可能无法运行。 |
| <span style="white-space: nowrap">`mlockall`</span> | 固定内存，避免运行中因页分配而停止。 | 推测在 Yocto RT 中为第一次响应增加了约 1ms 延迟。 |
| <span style="white-space: nowrap">`MALLOC_ARENA_MAX=1`</span> | 第一次响应为 207～299µs（Yocto RT）。 | 全部线程争用一个 arena，`malloc` 等待可能增加。 |

这里测得的最大值并不保证是上限。
而且，以下三个连原因都调查过的延迟，都发生在自己编写的控制处理之外，调查之前完全无法得知。

- Ubuntu 标准内核（PREEMPT_VOLUNTARY）：负载调用的 madvise。
- Yocto RT 无负载：使无优先级任务运行的内核机制（推测为 fair server）。
- Yocto RT 第一次响应：分配内存并填充为零的处理（推测由 glibc 的 arena 和 `mlockall` 导致）。

由于第一次响应的延迟只发生在第一个，因此我认为在开始控制前先发送一次即可避免。
能避免的前提是发送的消息大小和通信对端不发生变化。
如果存在可变长度消息或之后加入的节点（如 `ros2 topic echo`），则运行中也可能发生内存分配。

即使在 Linux 上，也可以通过长时间测试确认最大值。
但笔者认为，即使接受由此产生的验证成本，要穷尽所有延迟原因并预先保证上限，现实中也极其困难。
若要在保持 Linux 的同时进一步缩短延迟，可以将控制循环从 ROS 2 的 Executor 中分离为专用线程（`ros2_control` 的设计接近这种结构）。
仅为该线程分配高优先级和隔离的 CPU，并使其在运行中不分配内存（[ROS 2 文档](https://docs.ros.org/en/jazzy/Tutorials/Demos/Real-Time-Programming.html)）。
[图 4-1](#fig-4-1) 展示了 3.4 中测量的配置与该结构之间的差异。

![左侧是 3.4 中测量的配置：包含执行回调的 Executor 线程和 DDS 线程在内的 15 个线程，全部以 FIFO 80 的相同优先级运行在隔离的 CPU6 上。相同优先级的线程不会相互中断，因此推测回调会在 DDS 线程运行期间等待。右侧是在保持 Linux 的同时缩短延迟的结构：将控制循环作为从 Executor 分离的专用线程放在隔离的 CPU 上，Executor 和 DDS 线程则以较低优先级放在其他 CPU 上，并在线程间传递目标值和传感器值](/img/robotics/ros/ros2-yocto-rt-diagram-thread-layout.png)
*<a id="fig-4-1"></a>图 4-1　3.4 中测量的配置，以及在保持 Linux 的同时缩短延迟的结构（右侧结构未在本文中尝试）*

如果需求是保证延迟上限，并且不允许一个周期的延迟，建议将整个控制循环移出 Linux。
从传感器读取到向电机输出的过程，都闭合在 RTOS 或裸机微控制器中。
在缓存和总线竞争较少的简单微控制器上，自行决定运行的处理与中断后，最坏延迟不仅更容易依据测量值估计，也更容易通过计算估计。

但是，并不是移到微控制器后就会自动得到保证。
即使是 RTOS 或裸机，仍需要估计并在实际设备上确认 DMA 与 CPU 的总线竞争、禁止中断的区间以及中断嵌套等因素。
如果一个周期的延迟可能导致事故，还需要另行配备看门狗、切断电机输出的电路等用于停止的机制。

ROS 2 可用于上层处理，并通过 [micro-ROS](https://micro.ros.org/)、串口、CAN 通信等与微控制器交换目标值等低周期数据。
如果设计为每 1ms 通过通信发送指令，通信延迟会被叠加，因此前提是将整个循环（如果需要轨迹插补，也包括它）放在微控制器中。
相应地，微控制器侧的软件开发与维护、通信设计以及通信断开时的停止机制都会增加。
在微控制器内部，也应将通信接收处理的优先级设定得低于控制循环，以避免其延迟控制循环。

在第一次响应前先发送一次的方法、保持 Linux 的同时缩短延迟的结构、以及移至微控制器的配置，本文都尚未尝试。

后续文章计划整理在面向 ROCK 5C 的 Yocto 上部署 ROS 2 Jazzy 与 PREEMPT_RT 内核的步骤，以及测量方法的详细内容。
