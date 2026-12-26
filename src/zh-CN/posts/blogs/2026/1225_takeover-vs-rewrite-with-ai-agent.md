---
title: 自制糟糕代码：该让 AI「从零开始做」还是「接手维护」？
author: fuma-motoyama
date: 2026-12-25T00:00:00.000Z
tags:
  - リファクタリング
  - 生成AI
  - advent2026
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

这是 [is Developer Site Advent Calendar 2026](/events/advent-calendar/2026/) 第 25 天的文章。

## 前言

你是否有过出于兴趣写完后就一直搁置的代码？

我有一个 3 年前学生时代制作的、用于强化学习的程序。当时我随心所欲地写 Python，写出了神类、意大利面条代码、紧耦合、低内聚——堪称糟糕代码的典范。现在，我将借助 AI 的力量，加上工作第二年的应届生之力（其实几乎不需要），来重写它。

要让 AI 帮忙修改，有两种请求方式。

- **重做**：不提供现有代码，让它从零开始制作
- **接手**：提供现有代码，先梳理问题后再让它重做

这次，我会用上述两种方式修改过去制作的**让 AI 通过强化学习玩格斗游戏的代码**，比较哪种方式更轻松，以及哪种能产出更好的结果。

:::info
本次主题是用于让 AI 操作运行在 PC 上的格斗游戏的环境。游戏名称及特有信息将不予公开。文中展示的代码替换了名称，并省略了部分内容。
:::

## 主题

**我们要制作连接格斗游戏与 AI 的“环境”部分。**
（原始代码中也写了 AI 部分，但我打算用现成的库来替代。）

### 强化学习

以下是强化学习的典型构成。AI 向环境发送动作，环境返回奖励。AI 会通过不断重复这一过程进行学习[^1]。

```mermaid
flowchart LR
    AI["强化学习 AI<br>决定动作"]
    ENV["环境<br>（本次制作的部分）"]
    GAME["格斗游戏<br>持续运行"]

    AI -- "1. 动作" --> ENV
    ENV -- "4. 状态、奖励" --> AI
    ENV -- "2. 按键输入" --> GAME
    GAME -- "3. 坐标、伤害等" --> ENV

    style ENV fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```


AI 起初并不知道哪种动作更好，会胡乱行动。通过反复对战，逐渐开始选择能够增加奖励的动作，从而变得更强。

环境位于 AI 与游戏之间，负责协调这些交互。接收到 AI 的动作后，它会将对应的按键输入发送至游戏窗口。在等待按键输入生效后，它会读取游戏内存，获取坐标、伤害等数值。随后根据是否 KO 以及伤害的增减计算奖励，并将其与状态一同返回给 AI。当任一方被 KO 时，它会结束本次对战，并整理至可以开始下一场对战的状态。


### 制作环境的难点

本次处理的游戏没有为改造或外部操作提供基础设施。因为状态读取和按键输入都需要自行实现，出于以下原因，这应该是一个较难在不引入 Bug 的情况下完成的主题。让我们观察重做与接手各自会遇到多少困难。

- 读取到的数值代表什么、何时更新，没有任何地方说明
- 游戏不会暂停，因此“何时读取”“等待多少帧”会改变结果
- 即使数值异常也不会报错，在实际运行前很难察觉



## 实验

两种方式都通过聊天向 Claude 提出请求。

- 对于重做，先告知目标与运行环境，并以如下指示开始。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    不提供现有代码，从零开始制作。首先进行需求定义。
  </span>
</p>

- 接手则从如下指示开始。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    按照梳理现有代码的问题 → 确认设计 → 制作的步骤推进。
  </span>
</p>


| | 重做 | 接手 |
|---|---|---|
| 模型 | Claude Opus 5.5 | Claude Opus 5.5 |
| 现有代码 | 不提供 | 连同整个仓库一起提供 |
| 提供的参考资料 | 状态读取的示例代码 | 仓库 |
| 最初制作的文档 | 需求定义 | 当前类图与修改方针 |


- 因为是 3 年前制作的，很多具体实现已经忘得差不多了，所以在这种状态下进行“重做”。此外，为了不在“重做”时使用通过“接手”工作获得的知识，先进行“重做”实验。
- 获取状态需要游戏分析结果。“重做”时不进行这项工作，而是直接提供预先知识。


## 结果

### 工作量比较

| | 重做 | 接手 |
|---|---|---|
| AI 工作时间 | 约 15 分钟 | 约 11 分钟 |
| 人类发送的消息 | 8 次 | 6 次 |
| 实机运行时间 | 约 2 小时 | 约 30 秒 |

两种方式都在短时间内完成了能够基本运行的成果。
在“重做”中，发现了一个在 KO 刚发生后会被判定为输掉两次的 Bug。由于难以复现（并没有构建便于复现的环境），实机测试花费了较多时间。


### 类图

下面按顺序列出：

- 修改前
- “重做”完成后
- “接手”完成后

的类图。

#### 修改前

```mermaid
classDiagram
    direction TB
    class Env_param {
        配置值
        +per_reward_func()
    }
    class Env {
        +get_game_Handles()
        +reset()
        +step(action)
        +legal_actions()
        +close()
        +TrainingMode_reset()
        +TrainingMode_enemy_activate()
        +TrainingMode_enemy_deactivate()
        -get_observation()
        -calc_reward()
        -get_delay()
    }
    class Env_dummy {
        未被使用
        +reset()
        +step(action)
    }
    class Env_local {
        位于 AI 端仓库中
        +reset()
    }
    class ReadMemory {
        +peek_collected_param()
    }
    class Controller {
        +keyPress(value)
        +TrainingMode_reset()
        +TrainingMode_enemy_activate()
        +TrainingMode_enemy_deactivate()
    }
    class KeyValue {
        <<constants>>
        按键常量
    }
    class windbg {
        <<module>>
        调用 Windows API
    }
    class MemoryBasicInformation {
        +is_readable()
    }
    class defines {
        <<module>>
        类型别名
    }
    class config {
        <<module>>
        读取位置的配置
    }
    class utils {
        <<module>>
        +get_motion_variable()
        +get_motion_variable2()
        +get_label()
        +window_name_reset()
    }
    class label_csv {
        <<data>>
        动作标签
    }

    Env_param <|-- Env : 继承配置
    Env_param <|-- Env_dummy : 继承配置
    Env <|-- Env_local : 添加缺失处理
    Env *-- ReadMemory : 状态读取
    Env *-- Controller : 按键输入
    Env ..> windbg : 搜索游戏
    Env ..> utils : 结束时恢复名称
    Env_param ..> utils : 动作对照表
    Env ..> KeyValue : 将动作转换为按键
    Controller ..> KeyValue
    ReadMemory ..> windbg : 读取
    ReadMemory ..> config
    windbg ..> MemoryBasicInformation
    windbg ..> defines
    utils ..> label_csv
    utils ..> windbg

    style Env fill:#FED7D7,stroke:#C53030,stroke-width:3px,color:#222
```

:::info:Claude 指出的内容
- **`Env` 什么都在做**：它在一个类中承担了对战流程、观测构建、奖励计算、动作到按键的转换、菜单操作、游戏搜索与连接这 6 项职责。无论修改哪一项都要改 `Env`，并且不启动游戏就无法测试。
- **通过继承接收配置值**：`Env` 并不是“配置的一种”。如果只是想使用这些值，不继承、通过参数传入即可。
- **仅仅创建出来无法使用**：创建 `Env` 后，必须调用 `get_game_Handles()`，才能真正连接到游戏。调用顺序需要由使用方记住。
- **职责边界模糊**：菜单操作的 `TrainingMode_reset()` 同时存在于 `Env` 和 `Controller` 中。此外，等待恢复到初始位置的处理位于 AI 端通过继承 `Env` 实现的 `Env_local` 中。要了解环境的行为，需要阅读两个仓库。
- **组件也没有整理好**：`utils` 中同时混杂了制作动作对照表的处理与恢复窗口名称的处理。未使用的 `Env_dummy` 也仍然保留着。
:::

; ;


<div style="display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start;">
<div style="flex: 1 1 300px; min-width: 0;">

#### “重做”完成后

```mermaid
%%{init: {"class": {"nodeSpacing": 16, "rankSpacing": 36, "padding": 8}}}%%
classDiagram
    direction TB
    class FightEnv {
        +reset()
        +step(actions)
        -_observe()
        -_reward()
    }
    class Respawn {
        +update()
    }
    class actions {
        <<module>>
        +keys_for()
    }
    class GameClient {
        +read_state()
        +set_keys()
    }
    class GameState {
        <<dataclass>>
        坐标等
    }
    class win32 {
        <<module>>
        Windows API
    }

    FightEnv *-- Respawn : 等待复位
    FightEnv ..> actions : 转换为按键
    FightEnv *-- GameClient : 连接
    GameClient ..> GameState : 创建
    GameClient ..> win32

    style FightEnv fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```

</div>
<div style="flex: 3 1 460px; min-width: 0;">

#### “接手”完成后

```mermaid
%%{init: {"class": {"nodeSpacing": 16, "rankSpacing": 36, "padding": 8}}}%%
classDiagram
    direction TB
    class FightEnv {
        +reset()
        +step(action)
    }
    class FeatureBuilder {
        构建观测
    }
    class reward {
        <<module>>
        计算奖励
    }
    class actions {
        <<module>>
        +keys_for()
    }
    class Game {
        <<interface>>
        +read_state()
        +set_keys()
    }
    class GameClient {
        连接此电脑
        +key_down()
        +key_up()
    }
    class RemoteGame {
        连接其他电脑
    }
    class GameState {
        <<dataclass>>
        坐标等
    }
    class win32 {
        <<module>>
        Windows API
    }
    class utils {
        <<module>>
        为动作编号
    }

    FightEnv *-- Game : 连接
    FightEnv ..> actions : 转换为按键
    FightEnv ..> reward : 奖励
    FightEnv *-- FeatureBuilder : 观测
    Game <|.. RemoteGame
    Game <|.. GameClient
    GameClient ..> GameState : 创建
    GameClient ..> win32
    FeatureBuilder ..> utils

    style FightEnv fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```

</div>
</div>

“重做”与“接手”形成了几乎相同的结构。
（可能是因为我在重做时，已经看到了一定程度上像是正确答案的东西。）

不同之处在于，“接手”一方：

- 为了保持原有规格，创建了 Builder 类
- 具备“重做”一方忘记制作的 RemoteGame 功能（连接运行在其他 PC 上的游戏的功能）



## 思考

### 从“重做”的结果来看

- **没有受过去束缚，可以从规格重新审视**
  - 设计被收敛为必要的最小规模
  - 增加了原实现中没有的、同时操作 1P 和 2P 的功能
- **未提供的内容不会被制作出来**
  - 没有制作原实现中存在的、连接运行在其他 PC 上的游戏的功能

为了修复针对 1 次 KO 却判定为死亡 2 次的 Bug，实机测试花了 2 小时。这很难预见，因此可以说是重做的缺点。不过，即使是粗略的指示，也产出了几乎接近完成品的东西（我原本想加入“需要每次修改”之类的思考）。

还要注意一点：需求指示中存在遗漏。


### 从“接手”的结果来看

- **保留了过去的规格**
  - 为了维持原有规格，加入了 Builder 类
  - 原实现巧妙地规避了“重做”时遇到的 Bug，并将其继承下来
  - Bug 也被继承了

这次并不太需要保持环境内部的结构或类型，因此为了维持原有规格而增加类，多少有些浪费。

实机运行时间方面，重做约为 2 小时，而接手约为 30 秒。能够直接利用原本已经运行的机制，是接手的优势。

另一方面，仔细查看后发现接手一方存在问题。这是为角色动作类型编号的处理。

```python
converter = list(set(motion_variable.values()))
motion_variable = {k: converter.index(v) for k, v in motion_variable.items()}
```

Python 中 `set` 的顺序并不固定，可能会在每次启动进程时改变[^2]。这样一来，角色动作的数据就失去意义了。它不会报错，只会让 AI 变弱，因此是一个难以发现的问题。




### 从整体结果来看

| 适合重做的情况 | 适合接手的情况 |
|---|---|
| 使用者只有自己，不需要兼容性 | 还有其他正在使用的代码或数据 |
| 可以通过条目形式提供所需知识 | 规格没有文档，只能依赖代码 |
| 希望从规格开始重新审视 | 不想丢失细节功能 |

重做时，需要自己寻找遗漏的需求；接手时，则需要自己寻找残留的 Bug。





## 总结



**本案例（约 1000 行）中，重做是更好的选择。**

不过，重做一方也获得了过去游戏分析的成果，因此旧项目并非毫无意义。无论是重做还是接手，我认为关键都在于现在或过去的自己是否认真思考过需求。




[^1]: 本来游戏部分也属于环境的一部分，但为了便于说明而将其分离。

[^2]: 字符串的哈希值默认会在每个进程中随机化。可以通过环境变量 `PYTHONHASHSEED` 将其固定。
