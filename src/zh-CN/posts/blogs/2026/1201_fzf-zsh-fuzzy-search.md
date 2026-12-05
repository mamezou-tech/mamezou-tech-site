---
title: 【zsh+fzf】通过模糊搜索找出记忆模糊的“那个命令”“那个目录”
author: kosuke-uematsu
date: 2026-12-01T00:00:00.000Z
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags:
  - zsh
  - fzf
  - terminal
  - macOS
  - 開発環境
  - advent2026
image: true
translate: true

---

这是[is 开发者网站 2026 圣诞倒数日历](/events/advent-calendar/2026/)第 1 天的文章。

## 引言

刚开始工作、刚开始使用 MacBook 时，我几乎不使用终端。当前位于哪里、那个目录中有什么内容——一边确认这些信息一边反复执行 `cd` 和 `ls`，实在很麻烦。

重新执行命令也是一样。明明只是想再次输入之前用过的命令，即使不断按方向键，也很难找到目标。

改变这一状况的是 **fzf**。

自从引入它后，终端操作变得“直线化”了。“想前往那个名字的目录”“想再次执行当时输入的命令”这样的目标，几乎都能一击达成。

本文将介绍实现这一效果的配置。

---

## 完成后的效果

首先，来看一下配置完成后能够做到什么。

### Ctrl+R：模糊搜索并执行过去的命令

即使只隐约记得关键词，也无需通过方向键逐条查找，即可调出命令。下方 GIF 中，只需输入 `conti`，就能从命令历史中筛选并调出 `claude --continue`。

![通过 Ctrl+R 输入 conti，并从历史记录中调出 claude --continue 的效果](/img/blogs/2026/1201_fzf-zsh-fuzzy-search/ctrl-r-demo.gif)

### Ctrl+O：模糊搜索并跳转到曾经访问过的目录

即使不记得路径，只要还模糊记得名称，也能无需辗转执行 `cd` 和 `ls` 就直接到达。下方 GIF 中，只需输入 `claude`，即可跳转至过去访问过的 `~/.claude` 目录。

![通过 Ctrl+O 输入 claude，并跳转至 ~/.claude 目录的效果](/img/blogs/2026/1201_fzf-zsh-fuzzy-search/ctrl-o-demo.gif)

---

## 前提环境

本文已在以下环境中确认可正常运行。

| 项目           | 版本                                |
| -------------- | ----------------------------------- |
| OS             | macOS 27.2.1                        |
| Shell          | zsh 5.9                             |
| 包管理器       | Homebrew 7.0.17（已安装）           |

自 Catalina（10.15）起，macOS 的默认 Shell 为 zsh（[Apple 官方支持文档](https://support.apple.com/en-us/HT208050)）。可以通过以下命令确认当前使用的 Shell 及其版本。

```zsh
echo $ZSH_VERSION
```

在 zsh 中执行时，将显示类似 `5.9` 的版本号。如果没有显示任何内容，则可能正在使用 bash 等 zsh 以外的 Shell。

---

## 配置概览

配置分为以下 3 个步骤。

| 步骤 | 内容                                   | 可获得的功能                                   |
| ---- | -------------------------------------- | ---------------------------------------------- |
| 1    | 安装 fzf                               | 模糊搜索 UI                                    |
| 2    | 启用 fzf 的 Shell 集成                 | Ctrl+R / Ctrl+T / Alt+C                        |
| 3    | 编写连接 zsh 的 `cdr` 与 fzf 的函数    | Ctrl+O（跳转至曾经访问过的目录）               |

即使只完成步骤 2，也可以使用 Ctrl+R。不过，fzf 默认的 Alt+C 仅搜索“当前目录下”的内容。若要跨越“曾经访问过的目录”进行搜索，则需要在步骤 3 中结合 zsh 的 `cdr`。

---

## 步骤 1：安装 fzf

使用 Homebrew 安装。

```zsh
brew install fzf
```

---

## 步骤 2：启用 fzf 的 Shell 集成

在 `~/.zshrc` 中追加以下内容。

```zsh
# fzf Shell 集成（Ctrl+R: 历史记录搜索，Ctrl+T: 文件搜索，Alt+C: 目录跳转）
export FZF_CTRL_R_OPTS="--reverse"
source <(fzf --zsh)
```

各行的含义如下。

**`export FZF_CTRL_R_OPTS="--reverse"`**

这是通过 Ctrl+R 启动历史记录搜索时传递给 fzf 的选项。添加 `--reverse` 后，输入框会位于上方，候选项排列在其下方。fzf 默认将输入框显示在下方，因此这里将其反转，以便从上往下自然阅读。这只是个人偏好，如不需要可省略。

**`source <(fzf --zsh)`**

`fzf --zsh` 是输出用于将 fzf 集成到 zsh 的脚本（快捷键绑定和补全定义）的命令。通过 `source` 将其输出加载到当前 Shell 后，以下快捷键将生效。[官方发行说明](https://github.com/junegunn/fzf/releases/tag/0.48.0)中使用的是 `eval "$(fzf --zsh)"`，两种写法都可以。

| 快捷键       | 功能                                             |
| ------------ | ------------------------------------------------ |
| **Ctrl+R**   | 模糊搜索命令历史记录                             |
| **Ctrl+T**   | 模糊搜索当前目录下的文件                         |
| **Alt+C**    | 跳转至当前目录下的目录                           |

:::info:注意 fzf 的版本
`--zsh` 标志是在 [fzf v0.48.0](https://github.com/junegunn/fzf/releases/tag/0.48.0) 中新增的。在更早的版本中，无法使用 `fzf --zsh` 本身。此时需要加载 `~/.fzf.zsh` 或 `key-bindings.zsh` + `completion.zsh` 等单独的脚本。
:::

:::alert:macOS 中 Alt+C 无法生效时
在 macOS 的终端中，若保持初始设置，Option 键不会被视为 Alt（元键）。按下 Option+C 时只会输入 `ç`，而不会启动 fzf。对于 Terminal.app，请在“设置 > 描述文件 > 键盘”中启用“将 Option 键用作元键”。对于 iTerm2，请在“Settings > Profiles > Keys”中将 Option 键设为 `Esc+`。
:::

有关各选项及快捷键的详细信息，请参阅 fzf 官方文档。

- [fzf README - 设置 Shell 集成](https://github.com/junegunn/fzf#setting-up-shell-integration)
- [fzf README - 命令行快捷键绑定](https://github.com/junegunn/fzf#key-bindings-for-command-line)（包括 `FZF_CTRL_R_OPTS` 等）

---

## 步骤 3：使用 fzf 搜索目录历史记录（cdr + Ctrl+O）

在 `~/.zshrc` 中追加以下内容。cdr 的启用及与 fzf 联动的配置参考了[在 zsh 中使用 fzf 搜索命令和跳转历史记录](https://zenn.dev/nokogiri/articles/ec99e40df54555)。

```zsh
# --- 前半部分：记录最近跳转过的目录（cdr） ---
# cdr 是 zsh 4.3.11+ 标准内置的功能。macOS 的 zsh 中始终可用。
autoload -Uz chpwd_recent_dirs cdr add-zsh-hook
add-zsh-hook chpwd chpwd_recent_dirs

zstyle ':chpwd:*' recent-dirs-max 1000
zstyle ':chpwd:*' recent-dirs-file "${XDG_CACHE_HOME:-$HOME/.cache}/chpwd-recent-dirs"

# --- 后半部分：使用 fzf 筛选历史记录并执行 cd（Ctrl+O） ---
function fzf-cdr() {
  # cdr -l 会输出“编号␣␣~缩略路径”，因此去掉开头的编号，只提取路径
  local selected
  selected=$(cdr -l | sed -e 's/^[[:digit:]]*[[:blank:]]*//' | fzf --reverse --query "$LBUFFER") || return

  if [[ -z $selected ]]; then
    zle reset-prompt
    return
  fi

  # 将开头的 ~ 展开为 $HOME，并加引号以确保包含空格的路径不会出错
  local dir=${selected/#\~/$HOME}
  BUFFER="cd -- ${(q)dir}"
  zle accept-line
}
zle -N fzf-cdr
bindkey '^o' fzf-cdr
```

如代码中的注释所示，下面分为前半部分和后半部分来看。

### 前半部分：记录最近跳转过的目录（cdr）

`cdr` 是 zsh 标准提供的函数，用于返回过去曾跳转到的工作目录。历史记录会自动保存，并按最近优先的顺序排列。

**`autoload -Uz chpwd_recent_dirs cdr add-zsh-hook`**

将所需函数注册为延迟加载对象（在使用时才加载）。`-U` 用于抑制别名展开，防止加载函数时用户定义的别名混入函数主体。`-z` 表示以 zsh 风格加载，不受环境中的 `KSH_AUTOLOAD` 设置影响，强制使用 zsh 风格。

**`add-zsh-hook chpwd chpwd_recent_dirs`**

将 `chpwd_recent_dirs` 绑定到目录切换时触发的 `chpwd` 钩子上。**这样，每次执行 `cd` 时，目标位置都会自动记录到历史记录中。** 这是积累历史记录的核心部分。

**`zstyle ':chpwd:*' recent-dirs-max 1000`**

这是历史记录的保存数量。默认值为 20 条，因此这里增加至较多的 1000 条。

**`zstyle ':chpwd:*' recent-dirs-file ...`**

这是历史记录的保存文件。默认值为 `~/.chpwd-recent-dirs`。为了避免主目录变得杂乱，将其放置于 `~/.cache/` 下。如果已设置 `XDG_CACHE_HOME`，则优先使用该位置。

:::column:需要支持旧版 zsh 时
这里特意没有用 zsh 版本检查进行包裹，因为本文假定的 macOS 标准 zsh（5.x）始终可以使用 `cdr`。若还要支持旧版 zsh，可以使用 `autoload -Uz is-at-least; if is-at-least 4.3.11; then ... fi` 进行包裹。
:::

### 后半部分：使用 fzf 筛选历史记录并执行 cd（Ctrl+O）

下面按顺序查看函数 `fzf-cdr` 的处理过程。

**1. 将历史记录传递给 fzf 并选择一项**

```zsh
selected=$(cdr -l | sed -e 's/^[[:digit:]]*[[:blank:]]*//' | fzf --reverse --query "$LBUFFER") || return
```

这一行是处理的核心。

1. 使用 `cdr -l` 以“编号 + 目录”的形式输出历史记录列表（示例：`1    ~/work/project`）
2. 使用 `sed` **删除行首的编号和空白字符**，仅保留目录路径
3. 将剩余的路径列表传递给 `fzf`，进行模糊搜索

`--query "$LBUFFER"` 表示将命令行中正在输入的字符串作为初始搜索词传递给 fzf。选中的路径将保存到 `selected` 中。如果通过 Esc 退出 fzf，则会通过 `|| return` 不执行任何操作并结束。

:::alert:不要将 local 的声明和赋值合并为一行
`local selected` 的声明和 `selected=$(...)` 的赋值，**是有意分成两行写的**。如果合并为 `local selected=$(...)` 一行，退出状态会变成 `local` 自身成功时的状态（`0`）。这样在取消 fzf 时便无法捕获非零状态，导致 `|| return` 不生效。
:::

**2. 未选择任何内容时，重绘提示符并结束**

如果 `selected` 为空，则只使用 `zle reset-prompt` 重绘提示符后 return。

**3. 构造并执行跳转至所选路径的 cd 命令**

```zsh
local dir=${selected/#\~/$HOME}
BUFFER="cd -- ${(q)dir}"
zle accept-line
```

`cdr -l` 的输出使用了 `~` 缩略形式。但是，**存入变量中的 `~` 不会自动进行波浪号展开**。因此，通过 `${selected/#\~/$HOME}` 将开头的 `~` 替换为 `$HOME`，得到实际路径。

`${(q)dir}` 用于加引号，确保即使路径中包含空格或符号，也能够作为单个参数安全传递。`cd --` 中的 `--` 是分隔符，用于避免将以 `-` 开头的目录名称误识别为选项。

最后的 `zle accept-line` 会将构造好的 `BUFFER`（命令行）**如同按下 Enter 一样执行**。执行过的命令也会保留在命令历史记录中。

:::stop:注意包含空格的路径
如果简单地写成 `BUFFER="cd $selected"`，则对于 `~/space dir/sub` 这样**包含空格的路径，`cd` 会失败**。因为 `cd` 的参数会被拆分为 `~/space` 和 `dir/sub` 两个部分。macOS 中存在 iCloud Drive 的 `Mobile Documents` 等许多包含空格的路径，因此这会造成实际问题。如上所示，先将 `~` 展开为 `$HOME`，再使用 `${(q)dir}` 加引号，即使路径包含空格也能正确执行 `cd`。
:::

**4. 注册为小组件，并分配给 Ctrl+O**

通过 `zle -N fzf-cdr` 将创建的函数注册为 ZLE 小组件，然后使用 `bindkey '^o' fzf-cdr` 将其分配给 **Ctrl+O**。

以上 `cdr` / `zstyle` / `autoload` 的规范，可在 zsh 官方手册中的以下项目找到。

- [用户贡献 - 记住最近目录](https://zsh.sourceforge.io/Doc/Release/User-Contributions.html#Remembering-Recent-Directories)：`cdr` 等各项配置及官方引入步骤（Installation 项）
- [Shell 内置命令](https://zsh.sourceforge.io/Doc/Release/Shell-Builtin-Commands.html)：`autoload` 的 `-U` / `-z` 标志含义

---

## 应用配置并确认运行效果

应用配置。

```zsh
source ~/.zshrc
```

应用后，请尝试以下操作。

| 快捷键       | 会发生的效果                                                |
| ------------ | ----------------------------------------------------------- |
| **Ctrl+R**   | 启动 fzf 的筛选界面，可搜索命令历史记录                    |
| **Ctrl+O**   | 使用 fzf 筛选曾经跳转过的目录，并可直接跳转                |

:::info
Ctrl+O 的候选项会从应用配置**之后**执行 `cd` 的目录开始积累。刚完成配置时几乎不会显示候选项，但只要像平时一样工作，它们就会自然增加。
:::

---

## 总结

本文介绍了结合 zsh 与 fzf，找到记忆模糊的命令或目录的配置方法。

- **Ctrl+R**：仅需启用 fzf 的 Shell 集成，即可模糊搜索命令历史记录
- **Ctrl+O**：使用 zsh 的 `cdr` 积累跳转历史记录，再编写通过 fzf 筛选的函数，即可跳转至曾经访问过的目录

两者都只需在 `~/.zshrc` 中追加几行到十几行配置。如果你已经厌倦了来回执行 `cd` 和 `ls`，或不断连按方向键，不妨试试看。

---

## 参考资料

- [junegunn/fzf - GitHub](https://github.com/junegunn/fzf)
- [在 zsh 中使用 fzf 搜索命令和跳转历史记录 - Zenn](https://zenn.dev/nokogiri/articles/ec99e40df54555)（参考了 cdr + fzf 的配置）
- [zsh: 用户贡献 - 记住最近目录](https://zsh.sourceforge.io/Doc/Release/User-Contributions.html#Remembering-Recent-Directories)（`cdr` / `zstyle` 的官方文档）
