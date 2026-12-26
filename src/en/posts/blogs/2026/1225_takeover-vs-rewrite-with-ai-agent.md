---
title: >-
  Should You Have AI Rebuild Your Bad Homemade Code from Scratch or Take It
  Over?
author: fuma-motoyama
date: 2026-12-25T00:00:00.000Z
tags:
  - リファクタリング
  - 生成AI
  - advent2026
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---

This is the 25th article in the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

## Introduction

Do you have any code that you wrote as a hobby and then left untouched?

I have a reinforcement learning program that I created three years ago when I was a student. At the time, I wrote Python freely and recklessly, resulting in textbook bad code: god classes, spaghetti code, tight coupling, and low cohesion. I will rewrite it using the power of AI plus the power of a second-year new graduate (which was hardly needed).

There are two ways to ask AI to fix it:

- **Rebuild from scratch**: Do not provide the existing code; have it build everything from scratch.
- **Take over**: Provide the existing code, organize the problems, and then have it rebuild it.

This time, I will have it fix the code for an **AI that uses reinforcement learning to play a fighting game** that I created in the past, using these two approaches, and compare which is easier and which produces better results.

:::info
The subject is an environment for having AI operate a fighting game running on a PC. The name of the game and identifying information are omitted. The code shown has renamed identifiers and omits some portions.
:::

## Subject

**We will create the “environment” component that connects a fighting game and AI.**  
(The original code also included the AI component, but I intend to replace that with an existing library.)

### Reinforcement Learning

The following is a typical reinforcement learning structure. The AI sends actions to the environment, and the environment returns rewards. The AI learns through this repetition[^1].

```mermaid
flowchart LR
    AI["Reinforcement Learning AI<br>Decides actions"]
    ENV["Environment<br>(The component created here)"]
    GAME["Fighting Game<br>Runs continuously"]

    AI -- "1. Action" --> ENV
    ENV -- "4. State / Reward" --> AI
    ENV -- "2. Key input" --> GAME
    GAME -- "3. Coordinates, damage, etc." --> ENV

    style ENV fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```


At first, the AI does not know which actions are good and moves randomly. By repeating matches many times and gradually choosing actions that increase its rewards, it becomes stronger.

The environment mediates these interactions between the AI and the game. When it receives an action from the AI, it sends the corresponding key input to the game window. After waiting for the key input to take effect, it reads the game memory and retrieves values such as coordinates and damage. It then calculates the reward based on whether a KO occurred and changes in damage, returns it to the AI together with the state, and prepares the system to start the next match when either side is KO'd.


### The Difficulty of Building an Environment

The game handled here does not provide a framework for modding or external operation. Because both state reading and key input must be implemented from scratch, this should be a somewhat difficult subject to write without introducing bugs for the following reasons. Let us observe where rebuilding and taking over each encounter difficulties.

- The meaning of the retrieved values and when they are updated are not documented anywhere.
- The game does not pause, so the result changes depending on “when to read” and “how many frames to wait.”
- Even if a value is wrong, no error occurs, making issues difficult to notice until the system is actually run.



## Experiment

Both approaches were requested through a chat with Claude.

- For the rebuild, I first explained the goal and execution environment, then started with this instruction.

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    We will build it from scratch without the existing code. First, we will define the requirements.
  </span>
</p>

- The takeover began with the following instruction.

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    We will proceed in the following order: identify problems in the existing code → agree on the design → implement it.
  </span>
</p>


| | Rebuild from Scratch | Take Over |
|---|---|---|
| Model | Claude Opus 5.5 | Claude Opus 5.5 |
| Existing code | Not provided | Provided the entire repository |
| Materials provided as reference | Sample code for reading state | Repository |
| First document created | Requirements definition | Current class diagram and revision policy |


- Since I created this three years ago, I performed the “rebuild” while having largely forgotten the detailed implementation. Also, to avoid using knowledge gained during the “takeover” work while rebuilding, I conducted the “rebuild” experiment first.
- Retrieving the state requires the results of analyzing the game. I did not perform that analysis during the “rebuild”; instead, I provided prior knowledge.


## Results

### Comparison of Effort

| | Rebuild from Scratch | Take Over |
|---|---|---|
| AI working time | About 15 minutes | About 11 minutes |
| Messages sent by the human | 8 | 6 |
| Time spent running on the actual system | About 2 hours | About 30 seconds |

In both cases, something that worked end-to-end was completed in a short time.
In the “rebuild,” I found a bug where a KO was treated as two losses immediately afterward. Because it was difficult to reproduce (I had not created an environment where it could be reproduced), testing on the actual system took time.


### Class Diagrams

The class diagrams are shown in the following order:

- Before revision
- After completing the “rebuild”
- After completing the “takeover”

#### Before Revision

```mermaid
classDiagram
    direction TB
    class Env_param {
        Configuration values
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
        Unused
        +reset()
        +step(action)
    }
    class Env_local {
        Located in the AI-side repository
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
        Key constants
    }
    class windbg {
        <<module>>
        Windows API calls
    }
    class MemoryBasicInformation {
        +is_readable()
    }
    class defines {
        <<module>>
        Type aliases
    }
    class config {
        <<module>>
        Read location settings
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
        Motion labels
    }

    Env_param <|-- Env : Inherits configuration
    Env_param <|-- Env_dummy : Inherits configuration
    Env <|-- Env_local : Adds missing processing
    Env *-- ReadMemory : State reading
    Env *-- Controller : Key input
    Env ..> windbg : Game search
    Env ..> utils : Restore name on exit
    Env_param ..> utils : Motion mapping table
    Env ..> KeyValue : Convert action to key
    Controller ..> KeyValue
    ReadMemory ..> windbg : Reading
    ReadMemory ..> config
    windbg ..> MemoryBasicInformation
    windbg ..> defines
    utils ..> label_csv
    utils ..> windbg

    style Env fill:#FED7D7,stroke:#C53030,stroke-width:3px,color:#222
```

:::info:Issues Identified by Claude
- **`Env` does everything**: One class handles six responsibilities: match progression, observation construction, reward calculation, action-to-key conversion, menu operations, and game discovery and connection. Any change requires modifying `Env`, and testing cannot be done without launching the game.
- **Configuration values are received through inheritance**: `Env` is not “a type of configuration.” If it merely needs to use values, they can be passed as arguments rather than using inheritance.
- **It cannot be used immediately after creation**: After creating `Env`, you must call `get_game_Handles()` before it connects to the game. The user must remember the order in which to call these methods.
- **Responsibility boundaries are unclear**: The menu operation `TrainingMode_reset()` exists in both `Env` and `Controller`. In addition, the process that waits until the initial position is restored exists in `Env_local`, which inherits from `Env` on the AI side. To understand how the environment works, you need to read two repositories.
- **The components are not organized either**: `utils` contains both the processing for creating motion mapping tables and the processing for restoring the window name. The unused `Env_dummy` also remains.
:::

; ;


<div style="display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start;">
<div style="flex: 1 1 300px; min-width: 0;">

#### After Completing the “Rebuild”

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
        Coordinates, etc.
    }
    class win32 {
        <<module>>
        Windows API
    }

    FightEnv *-- Respawn : Wait for respawn
    FightEnv ..> actions : Convert to keys
    FightEnv *-- GameClient : Connection
    GameClient ..> GameState : Creates
    GameClient ..> win32

    style FightEnv fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```

</div>
<div style="flex: 3 1 460px; min-width: 0;">

#### After Completing the “Takeover”

```mermaid
%%{init: {"class": {"nodeSpacing": 16, "rankSpacing": 36, "padding": 8}}}%%
classDiagram
    direction TB
    class FightEnv {
        +reset()
        +step(action)
    }
    class FeatureBuilder {
        Constructs observations
    }
    class reward {
        <<module>>
        Reward calculation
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
        Connects to this PC
        +key_down()
        +key_up()
    }
    class RemoteGame {
        Connects to another PC
    }
    class GameState {
        <<dataclass>>
        Coordinates, etc.
    }
    class win32 {
        <<module>>
        Windows API
    }
    class utils {
        <<module>>
        Motion numbering
    }

    FightEnv *-- Game : Connection
    FightEnv ..> actions : Convert to keys
    FightEnv ..> reward : Reward
    FightEnv *-- FeatureBuilder : Observations
    Game <|.. RemoteGame
    Game <|.. GameClient
    GameClient ..> GameState : Creates
    GameClient ..> win32
    FeatureBuilder ..> utils

    style FightEnv fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```

</div>
</div>

The “rebuild” and “takeover” resulted in almost the same structure.
(Perhaps because I had already seen something that looked fairly correct during the rebuild.)

The differences are that the “takeover” side:

- Created a Builder class to preserve the original specification.
- Includes the RemoteGame feature—a connection feature for games running on another PC—which I forgot to create on the “rebuild” side.



## Discussion

### Findings from the “Rebuild”

- **It allowed a review based on the specification without being constrained by the past**
  - The design was consolidated into the minimum necessary structure.
  - It added the ability to operate Player 1 and Player 2 simultaneously, which did not exist in the original implementation.
- **What is not provided will not be created**
  - It did not create the feature for connecting to games running on another PC, which existed in the original implementation.

It took two hours of actual-system testing to fix the bug that made one KO trigger two death determinations. Since this was difficult to foresee, it can be considered a drawback of rebuilding. Still, something nearly complete came out from rough instructions alone (I wanted to include an observation such as “it will require repeated revisions,” but that was not the case).
It is also worth noting that there were omissions in the requirements.


### Findings from the “Takeover”

- **It preserved the past specification**
  - A Builder class was added to preserve the original specification.
  - The original implementation had cleverly avoided the bug that caused trouble during the “rebuild,” and that behavior was carried over.
  - Bugs were carried over as well.

In this case, there was little need to preserve the internal structure or types of the environment, so adding a class just to maintain the original specification was somewhat wasteful.

The time spent running on the actual system was about 30 seconds for the takeover, compared with about two hours for the rebuild. Being able to use an already working mechanism as-is is a strength of taking over.

On the other hand, on closer inspection, I found an issue on the takeover side. It is in the processing that assigns numbers to types of character motions.

```python
converter = list(set(motion_variable.values()))
motion_variable = {k: converter.index(v) for k, v in motion_variable.items()}
```

The ordering of a Python `set` is not fixed and can change each time the process starts[^2]. This makes the character motion data meaningless. Since no error occurs and the AI merely becomes weaker, it is a difficult issue to notice.




### Overall Findings

| When Rebuilding Is Suitable | When Taking Over Is Suitable |
|---|---|
| You are the only user, and compatibility is unnecessary | Other code or data relies on it |
| You can provide the necessary knowledge in bullet points | The specification is undocumented, and the code is the only source of truth |
| You want to reconsider it from the specification onward | You do not want to lose detailed features |

With rebuilding, you must find missing requirements yourself; with taking over, you must find the bugs that remain yourself.





## Conclusion



**For this case (approximately 1,000 lines), rebuilding was the right choice.**

However, the rebuild side was also given the results of past game analysis, so the old project was not wasted. For both rebuilding and taking over, I believe what matters is whether your present or past self seriously considered the requirements.




[^1]: Strictly speaking, the game component is also part of the environment, but they are separated here for explanatory purposes.

[^2]: Hash values for strings are randomized per process by default. They can be fixed with the `PYTHONHASHSEED` environment variable.
