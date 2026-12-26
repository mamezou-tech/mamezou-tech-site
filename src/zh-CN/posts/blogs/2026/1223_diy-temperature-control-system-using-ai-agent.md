---
title: 尝试利用 AI DIY 一个扩展坞温度控制系统
author: shuji-morimoto
date: 2026-12-23T00:00:00.000Z
tags:
  - DIY
  - 電子工作
  - ATtiny13A
  - 生成AI
  - advent2026
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
translate: true

---
<a id="ds_overview"/></a>
这是[is 开发者网站 Advent Calendar 2026](/events/advent-calendar/2026/)第 23 天的文章。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/ds_overview.jpg)

## 开发扩展坞温度控制系统的动机 
回过神来已经是圣诞季了。今年也过得真快啊。那么，公布我的 2026 年度最佳购入产品。
那就是……[CalDigit TS4 扩展坞](https://www.caldigit.com/ja/thunderbolt-station-4-ja/)。
笔记本电脑只需一根 Thunderbolt USB-C 线缆，就能连接所有外围设备。

- 连接两台显示器（其中一台仅通过一根 USB-C 线缆供电和传输图像）
- 98W 供电，无需电源适配器
- 桌面更加整洁（大多数接口位于背面）
- 配备 LAN 端口（可与备用开发 PC 直接连接）
- USB 接口与笔记本电脑开机联动（很朴素但很方便）
- 静音（很重要）
- 还可通过 USB PD 充电

:::info
由于没有 HDMI 接口，因此只能连接支持 Thunderbolt 4 / USB4 或 DisplayPort 的显示器。
:::

携带笔记本电脑时，只需拔掉一根线缆。总之接口数量非常多，PC 操作变得极其舒适。

虽然低调且并非必需，但它对桌面布置[^1]有很大的帮助。
不过，键盘是有线的，因此仍需切换😢

令人担心的是发热问题。铝制机身兼作散热片，因此发烫也是无可奈何的。

于是，怀着“平时多谢关照”的心情，我决定 DIY 一个使用冷却风扇的温度控制系统。

## 部件选型
一如既往地寻找价格低、性价比高的产品。只是调查各种网站就已经很有趣了，但买完之后发现更好的产品，这是常有的模式。或者，也会出现“原来我已经买过了却忘了”的常见情况。

### PWM 控制冷却风扇
购买的冷却风扇就是这个。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/cooling_fan.jpg)

- 4 针 PWM 控制，12V 驱动
- 风扇通过 25kHz 的 PWM 旋转
- 厚度仅 12mm，非常薄（尺寸也与扩展坞几乎相同）
- 转速为 500～1800rpm，较低且安静（由于叶片数量较多，仍具有风量）
- 便宜（在 [AliExpress](https://ja.aliexpress.com/item/1005010050904041.html) 购买）

:::info
出于安全考虑，在风扇背面安装了风扇保护网，因此厚度增加了约 5mm。
:::

只要让铝制机身稍微吹到风就足够了，因此这款即使低转速也有风量的风扇非常合适。
我会给扩展坞垫上约 30mm 高的木制底座，并从下方通过风扇送风。计划在底座侧面安装用于温度控制的万能板。

### 升压型 DC-DC 转换器
冷却风扇是 12V 驱动，但我想方便地通过 USB 供电。使用 USB PD 太麻烦了，因此决定将普通 USB 1.x/2.0（5V/500mA）的电压升至 12V。选择的是使用 `MT3608` 的升压模块。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/mt3608.jpg)

照片中的 U1 是 `MT3608`。转动蓝色矩形右上方的调节螺丝，便可改变输出电压。

- 输入电压支持 DC 2V～24V
- 带 USB 输入接口（取决于模块）
- 输出电压可在输入电压至最高 28V 之间调节
- 最大输出电流为 2A
- 转换效率为 93%
- 便宜（在 [Amazon](https://www.amazon.co.jp/mt3608/s?k=mt3608) 上每个约 100 日元）

作为备用，我还购买了另一款更小型的升压型 DC-DC 转换器，但由于线圈啸叫[^2]和供电不足，无法使用。

### 温度传感器
使用很久以前购买的 Arduino 开发套件附带的 `TMP36`。这是一种根据温度输出对应电压的传感器。
在微控制器中，通过 ADC[^3] 将该电压转换为数字值。为了减小测量误差，软件会对多次测量值取平均。

- 25℃ 时输出 0.75V，50℃ 时输出 1.0V（线性[^4]）
- 10mV 表示 1℃，因此，**一旦作为基准电压的 5V 波动，测量值就会不稳定**
- 相当贵（[秋月电子](https://akizukidenshi.com/catalog/g/g114188/)）


## 硬件开发

### 电路设计
电路图使用方便易用的 [BSch3V](https://www.suigyodo.com/online/schsoft.htm) 绘制。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/circuit.png)

按模块划分电路后，能够更清晰地绘制。
逻辑结构（电路与布线的连接关系）和物理结构（物理布线）果然还是分开比较好。

`串行通信`、`升压模块`、`微控制器控制`中使用的电阻 `R` 和电容 `C`，均按照数据手册及模块说明书中的记载进行组装。
`PWM 风扇`和`温度传感器`的电路则根据 AI 的建议进行了改进（后述）。

### 电路板设计
为了控制高度，电路板采用横向较长的布局。布线使用 `BSch3V` 的图层功能，以画图的方式设计。自己能看懂就行。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/circuit_simple.png)

- 考虑对称性和方向
- 布局尽量避免布线交叉
- 塞进较小的区域内

:::info
这是改进前的布线图，因此与电路图并不一致。
:::

### 电路板装配
无论怎样做，布线都会交叉。让线路绕行、绕到背面、使用跳线[^5]、飞线、绝缘片等，可谓想尽各种办法。一旦焊接之后，剥离非常麻烦，外观也会变差，因此希望一次就搞定。反复模拟，或是提不起干劲而一拖再拖，花了不少时间。

部件安装在正面，布线在背面完成。画出来的布线图是从正面看的，所以我在焊接时会翻转图片来查看。

正面

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/universal_board_front.jpg)

- 正面干净整齐
- 边缘进行了倒角
- 用热缩管将温度传感器的线缆整齐收束，并设计为可拆卸
- 对于 4 针接口，为避免混淆 GND 与电源，使用记号笔进行了着色

背面

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/universal_board_backside.jpg)


- 背面离理想状态还很远。这就是现实
- 这是采纳 AI 改进方案、追加电容和电阻并进行旁路手术之后的状态
- 布线交叉的部分通过绝缘片分为两层


### 最终形态
装上木制底座，并在其侧面安装了完成的温度控制板。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/side_mounted.jpg)

- 用于风扇控制的 PWM 布线
    - 4 针（转速获取用端子未使用）
- 温度传感器线缆
    - 热缩管（3 芯） 
- 用于串行通信的布线
    - 4 针（电源端子未使用）
    - 末端连接 USB 转串口转换器
- USB-C 插槽
    - 提供 5V 电源

通过中央的升压模块将 5V 升压为 12V，并向风扇供电。中央略微偏右位置的黑色部件就是 ATtiny13A。
关于 ATtiny13A 的概要、PWM 控制（高速 PWM 波形生成）和串行通信的说明，请参阅过去的文章。

@[og](https://developer.mamezou-tech.com/blogs/2025/03/28/ir-remote-control-with-attiny13a_epi1/)

@[og](https://developer.mamezou-tech.com/blogs/2025/03/28/ir-remote-control-with-attiny13a_epi2/)


将扩展坞放在上面并合体（对接）。这才是真正的扩展坞啊😁
将温度传感器强行贴在机身上的效果，就是[文章开头的照片](#ds_overview)。


### 与扩展坞的接口连接
在扩展坞背面的两个 USB-A 端口中，连接了通往 USB-C 的 5V 电源和 USB 转串口转换器。
此外，还连接了 LAN 线缆、与 PC 连接的 Thunderbolt 线缆、两台外接显示器等。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/ds_backside.jpg)

右上方安装了温度传感器。温度传感器的线缆部分用[鞋胶 Shoe Goo（鞋类修补材料）](https://www.shoegoo.co.jp/)粘合。它与普通胶水不同，是合成橡胶，所以大概可以干净地剥下来💦 通过绝缘片使传感器部分紧贴铝制机身。

中央附近有凹凸，无法安装。“手感传感器”（手摸的感觉）没有感觉到中央和边缘有太大温差，因此选择安装在边缘。



## AI 驱动的软件开发
软件开发全面交给了 AI（OpenAI 的 Codex，模型为 GPT-6.2 Astra）。

我通过 AGENTS.md 描述了希望它如何工作。部分内容参考了网络上的信息。

<details>
<summary>AGENTS.md（点击显示全文）</summary>

```markdown:AGENTS.md
# AGENTS.md

## 通用
- 在撰写面向人类阅读的文字（注释、提交消息、对提示词的回复等）时，请尽可能使用更少的词语。
- 请谨慎选择每一个词，并将文字量严格控制在最低限度。
- 简洁地陈述要点。“越少越好”。
- 避免使用最高级表达和赞美。
- 请不要说“你绝对是对的”之类的话。
- 请传达冷酷而严然的事实。


## 环境
- Codex 自身为测试使用而生成的输入输出数据仅限放在上一级目录的 `agent_work` 文件夹中，并在测试用文件夹中管理
- 不得编辑或删除 backup、reference 文件夹中的文件
- 微控制器为 ATtiny13A、1.2MHz、3～5V 驱动、禁用 BOD 
- 使用 C、C++ 实现
- 代码越简单越好
- 代码应尽量减小数据大小
- 使用中断控制，实现低功耗运行的代码
- 代码应高速运行

## 规划与设计
- 添加、删除或修改代码时，先与用户确认将如何进行
- 设计应对人来说简单
- 实现应对人来说简单
- 若要提高健壮性，应向用户说明理由并确认是否应用
- 可能变更的值或规范所规定的值，应以含义明确的常量表示。
- 请将代码缩进控制到最低限度。
- 积极利用提前 return 和 continue。
- 保持函数名简短。请控制在 30 个字符以内。
- 实现功能时，应尽可能将修改行数控制在最低限度。

## 编码规则
- 不使用 Arduino API
- 不定义 main() 函数，而实现 setup() 和 loop()
- if、while 等即使只有单行处理，也务必使用 {} 包裹
- 字符编码使用 UTF-8
- 换行符使用 CRLF
- 代码中不要使用字面量（Magic Number），尽可能使用常量
    - 当该常量的含义涉及计算或单位换算等时，应在注释中标记该公式
- 调试输入输出使用 BasicSerial3 库
    - 不得编辑该文件

## 注释、API 参考
- setup() 中寄存器的设置较难理解，因此也应在注释中说明寄存器的含义和设置
- 对函数内各个成块的处理分别添加注释
- 对全局变量、局部变量、函数等，描述参数和返回值
- 注释或 API 说明只有一行时，不需要句号（。）
- 在注释或 API 中使用 `()括号` 时，请使用 `(注释)` 而不是 `（注释）`
```

</details>
<br>

在请 AI 帮忙之前，我自己分别编写了风扇控制、串行通信和温度测量的代码，并确认了电路的工作情况。然后将从中获得的见解整理为规格书，交给了 AI。

实际上，我是逐步添加功能的。以下是最终版规格书。

<details>
<summary>spec.md（点击显示全文）</summary>

```markdown:spec.md
# PwmFanControl 规格

## 硬件规格
- 微控制器使用 ATtiny13A
- 微控制器的工作时钟为 1.2MHz（已设置熔丝位）
- 电路请参阅 `circuit.png`

## 工作规格
- PWM 控制的 TOP 值设为 46（25kHz）
- 能够进行 UART 通信，并使用 `<BasicSerial3.h>`
    - 使用 PB3（2 号引脚），切换 IN 与 OUT
    - 能够接收外部命令来变更控制方式
    - 能够接收外部命令来输出当前状态
- 控制方式包括 `温度控制方式` 和 `速度控制方式`
- `温度控制方式`根据 TMP36 温度传感器测得的温度调节风扇转速，使温度维持在指定温度
    - 可指定的温度范围为 20℃ 至 40℃
    - 温度传感器的值会受到电源电压和 PWM 噪声的较大影响，因此 ADC 值按以下处理计算
        - 计算自由运行 47 次的简单平均值，执行 5 次后，再取这些值的平均作为当前温度
    - PWM 占空比可在 1/TOP 值至 TOP 值/2 的范围内控制
    - 使用滞回控制，并以模糊方式处理
    - 切换至 `温度控制方式` 时，重复 3 次 LED 长亮后熄灭的动作
- `速度控制方式`可选择以下 3 个模式之一，并设置风扇转速
    - `速度控制方式`的模式和 PWM 控制如下（占空比最大约为 33%，不进行高速旋转）
    - 按下按钮时切换至速度控制，并以轮询方式循环模式
    - 按下按钮时，在切换模式的同时让 LED 闪烁，以便知道当前处于哪个模式

|模式|说明|PWM 控制（OCR0B 值）| 占空比  | LED 闪烁处理      |
|------|----|----------------|---------------|------------------|
|  0   |微风| 1              |1/TOP 值（约 2%）  | 长亮后熄灭 |
|  1   |弱风| 6              |6/TOP 值（约 15%） | 短闪 1 次      |
|  2   |中风| 15             |15/TOP 值（约 33%）| 短闪 2 次      |

- 微控制器上电时的初始状态为 `温度控制方式`，控制温度使其不超过 25℃
    - 启动时保持约 3 秒 80% 占空比，之后在约 3 秒内降至温度控制范围
    - 不使用 EEPROM

- 采用间歇运行或休眠状态；进行按钮操作或 UART 通信时从休眠中唤醒并处理


## 通信设置

- 9600bps、8N1（数据 8 位、无校验、1 位停止位）
- PB3（2 号引脚）收发共用的半双工 UART
- 使用 ASCII 每次发送一行，接收响应后再发送下一行

输入行尾可以是 LF（`\n`）、CR（`\r`）、CRLF（`\r\n`）中的任一种。CRLF 连续发送 2 字节。响应行尾为 LF。

## 命令
串行通信中的命令收发格式

| 输入（不含换行） | 处理 | 响应示例 |
| --- | --- | --- |
| `s0` | 切换至 `速度控制方式`，模式设为 0（微风） | `s0\n` |
| `s1` | 切换至 `速度控制方式`，模式设为 1（弱风） | `s1\n` |
| `s2` | 切换至 `速度控制方式`，模式设为 2（中风） | `s2\n` |
| `t24`| 切换至 `温度控制方式`，维持在指定温度以下。指定温度可设为 20 至 40 的整数 | `t24\n` |
| `1`～`99` | 计算指定次数的 47 个样本平均值，并以逗号分隔返回 | `3` → `253,254,253\n` |
| `v<电压>` | 将基准电压设置为 4500～5500mV 的十进制整数。输入示例 `v4500` | `v4500\n` |
| `s` | 返回当前控制方式（s、t）、该方式下的设定温度或模式数字、传感器温度（计算自由运行 47 次的简单平均值，执行 5 次后取平均值）、占空比（整数 %）、基准电压设置 | `s1,253,15%,v4500\n`, `s2,253,33%,v4500\n`, `t28,253,43%,v5050\n` |
| `` | 仅换行时，执行 `s` | 与 `s` 相同 |

重启后的基准电压为 5000mV。对于范围外的值和不支持的命令，返回 `?\n`。
```

</details>
<br>


从这里开始速度就非常快了。电路图和规格书花了好几个小时制作，而 AI 我觉得大约 10 到 20 分钟就完成了。


```
- 使用滞回控制，并以模糊方式处理
```

最重要的温度控制算法[^6]，因为思考起来很麻烦，我用模糊的措辞直接全权交给它了，但它没有任何抱怨地实现了。

这里有一个疑问。

**ATtiny13A 的程序大小上限为 1024 字节。**

<font color="#ff0000">我本来认为不可能塞进这么多功能，那么究竟是如何实现的呢？</font>

起初约为 700 字节。每次添加功能，大小都会增加，当我想着“下次肯定会超出上限”时，果不其然出现了编译错误。随后 AI 生成了超过 100 种模式的测试代码，开始编译并比较大小。

1. 起初它建议减少字符串，我同意了
1. 接着它建议停止日志输出，我同意了
1. 接着它生成了 `static __attribute__((noinline)) void print_temp(uint16_t mv)` 等让编译器不进行内联展开的代码
1. 还将除法等转换为移位运算，并针对 x 乘以 10 使用 `(x << 3) + (x << 1)` 等技巧性优化
1. 最后在各种地方使用了内联汇编

虽然能够按规格工作，但优化到这个程度，我自己已经读不懂代码了[^7]。我决定将实现交给 AI，通过聊天确认代码含义，想要修改时就直接修改规格书。


## 温度传感器测量值稳定化措施
最初的电路中，每次测量温度都会波动数摄氏度，无法控制风扇。因此我咨询了 AI，并采取以下措施。

### 硬件方面的问题与对策

- PWM 风扇旋转时基准电压下降，导致温度传感器测量值产生误差，因此将电源从 USB 转串口转换器改为供电能力更充裕的 USB 电源
- 即使温度传感器连续测温，测量值有时也会相差超过 3℃，因此添加使用电阻和陶瓷电容构成的 RC 低通滤波器
- PWM 风扇会叠加高频噪声，因此额外添加陶瓷电容和电解电容作为去耦电容
- PWM 风扇的 GND 使用与其他部分分开的独立线路布线

### 软件方面的问题与对策
- 基准电压下降会导致 ADC 产生误差，因此可以指定温度计算时使用的基准电压
- 以自由运行（连续转换）方式进行 ADC 并计算简单平均值，执行 5 次后取其平均值作为当前温度
- 将 PWM 风扇的占空比限制在最大 50%（100% 为全速旋转），以降低功耗


## 通过 AI 联动实现智能家电化
设备完成后，我进一步尝试用 AI 做各种事情。

### 开发基于 Web 的串行通信终端
要确认串行通信是否正常，需要 `Tera Term` 这类终端软件。但是，现代浏览器提供了 Web Serial API，JavaScript 可以通过它直接读写串行端口，或通过 USB、Bluetooth 模拟串行通信的设备。

因此，我让 AI 制作了基于 Web 的简单设置（功能受限）串行通信终端服务。参考 `Tera Term` 的行为，对工作规格、布局、光标闪烁时机等细节进行了具体指示。虽然规格书遗失了，但我也让它制作了指南，因此只要再次交给它，应该就能制作出相同的东西。

- [仓库](https://github.com/shuji-morimoto/serial-terminal)
- [试用：Web-Based Serial Communication Terminal（GitHub Pages）](https://shuji-morimoto.github.io/serial-terminal/serial-terminal.html)
    - 使用时，需要在本地 PC 上连接 USB 转串口转换器等设备
- [指南](https://shuji-morimoto.github.io/serial-terminal/serial-terminal-guide_jp.html)
- [Guide](https://shuji-morimoto.github.io/serial-terminal/serial-terminal-guide.html)


### MCP 服务器化
为了能从 ChatGPT 控制风扇，我让它制作了 MCP 服务器。

MCP 服务器的启动方式主要有两种。
|方式|启动方法|特点|
|--|--|--|
|stdio 方式|MCP 客户端按需启动|适合本地连接|
|HTTP 方式|通常单独启动服务器|适合持续运行和多客户端连接|

既然要连接本地设备，毫无疑问只能选择 stdio 方式。
经过多次问答后，最后给出了以下指示。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    我想通过自然语言设置温度，并持续进行自动控制。<br>
    请提出 MCP、Skill、常驻程序、ATtiny13A 的架构方案。
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    请使用 Python 构建满足 [spec.md](/path/to/spec.md) 命令要求的 MCP 服务器。<br>
    此时，输入输出请使用 stdio
  </span>
</p>

制作出的就是这个 Python 脚本。

<details>
<summary>server.py（点击显示全文）</summary>

```python:server.py
"""用于操作 ATTINY13A PWM 风扇的 stdio MCP 服务器"""

import argparse
import re
from threading import Lock

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from serial import EIGHTBITS, PARITY_NONE, STOPBITS_ONE, Serial, SerialException

BAUD_RATE = 9600
UART_TIMEOUT = 3.0  # 秒
MAX_REPLY_BYTES = 99 * (4 + 1)  # 99 条 ×（温度 4 个字符 + 分隔符或 LF）
COMMAND = re.compile(
    r"s[0-2]?|t(?:[23][0-9]|40)|[1-9][0-9]?|"
    r"v(?:4[5-9][0-9]{2}|5[0-4][0-9]{2}|5500)"
)


def exchange(port: str, payload: bytes, echo: bool) -> str:
    """向 port 发送 payload，若启用 echo，则排除发送内容后返回响应"""
    try:
        with Serial(
            port=port,
            baudrate=BAUD_RATE,
            bytesize=EIGHTBITS,
            parity=PARITY_NONE,
            stopbits=STOPBITS_ONE,
            timeout=UART_TIMEOUT,
            write_timeout=UART_TIMEOUT,
        ) as uart:
            uart.reset_input_buffer()
            uart.write(payload)  # CRLF 也通过一次写入发送
            if echo and uart.read(len(payload)) != payload:
                raise ToolError("无法确认 UART 中发送数据的回显")
            reply = uart.read_until(size=MAX_REPLY_BYTES)
    except SerialException as error:
        raise ToolError(f"{port} 的 UART 通信失败: {error}") from error

    if not reply.endswith(b"\n"):
        raise ToolError("未能从 UART 接收到以 LF 结尾的响应")
    try:
        return reply.decode("ascii")
    except UnicodeDecodeError as error:
        raise ToolError("UART 的响应不是 ASCII") from error


def create_server(port: str, echo: bool) -> MCPServer:
    """返回使用 port 和回显设置的 MCP 服务器"""
    server = MCPServer("pwm-fan-control")
    uart_lock = Lock()

    @server.tool(structured_output=False)
    def pwm_fan_control(command: str = "") -> str:
        """向风扇逐行发送 ASCII 命令，并返回包含末尾 LF 的响应

        s0～s2 为速度设置，t20～t40 为目标温度（℃）设置，
        1～99 为温度测量次数，v4500～v5500 为基准电压（mV）设置。
        s 或空字符串用于查询状态。响应中的传感器温度单位为 0.1℃。
        可省略行尾，也支持 LF、CR、CRLF。无效命令的响应为 ? 和 LF。
        """
        body = command.removesuffix("\n").removesuffix("\r")
        if body and not COMMAND.fullmatch(body):
            return "?\n"

        payload = command.encode("ascii")
        if command == body:
            payload += b"\n"

        # 半双工 UART 必须在响应结束后再发送下一项请求
        with uart_lock:
            return exchange(port, payload, echo)

    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", required=True, help="实际设备的串行端口（例如 COM8）")
    parser.add_argument("--echo", action="store_true", help="排除 UART 的发送回显")
    args = parser.parse_args()
    create_server(args.port, args.echo).run(transport="stdio")
```

</details>
<br>

此脚本通过正则表达式检查输入，并将命令发送给微控制器。将自然语言转换为命令的是调用方。

接下来是注册 MCP 服务器。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    要将创建的 MCP 服务器安装到 ChatGPT Desktop 版，该怎么做？
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    按照该步骤注册到 ChatGPT Desktop 的 Codex，<br>
    并确认能够通过 `pwm_fan_control` 运行 COM8 的状态查询 s
  </span>
</p>

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/mcp_settings.png)

转眼之间便完成了 MCP 服务器的创建和注册。


### Skill 化
最后，我将以下 3 项交给 AI，让它将 MCP 服务器的操作步骤、规则和工具的联动方式整理成 Skill。

- 规格书
- 源代码
- MCP 服务器的源代码

<details>
<summary>SKILL.md（点击显示全文）</summary>

```markdown:SKILL.md
---
name: pwm-fan-control
description: 通过 MCP 操作和监控 ATtiny13A 的 PWM 风扇。用于状态查询、微风等速度切换、目标温度和基准电压变更，以及温度和 PWM 输出的定时记录与绘图。
---

# PWM 风扇控制

以 `{"command":"s"}` 的形式，将 ASCII 命令逐行传递给 MCP `pwm-fan-control` 的 `pwm_fan_control`。
输入中的换行可以省略，响应以 LF 结束。收到响应后再发送下一条命令。

| 类别 | 输入 | 含义 |
| --- | --- | --- |
| 查询 | `s`、空字符串、省略参数 | 按顺序返回控制设置、传感器温度、PWM 占空比、基准电压 |
| 测量 | `1`～`99` | 仅获取指定数量的温度值，以逗号分隔。每个值均为 47 个样本的平均值 |
| 变更 | `s0`、`s1`、`s2` | 切换至速度控制。依次为微风、弱风、中风 |
| 变更 | `t20`～`t40` | 切换至温度控制。目标为整数 ℃ |
| 变更 | `v4500`～`v5500` | 将基准电压设置为整数 mV |

- 状态响应 `s0,253,2%,v4500\n` 表示微风、25.3℃、PWM 2%、基准电压 4500mV。
- 温度为带符号整数除以 10。开头为 `t24` 时，表示目标为 24℃。

- 仅变更请求中指定的设置。
- 确认变更响应是否与发送命令一致，并通过 `s` 核对设置。
- 微风时确认 `s0` 与 PWM 2%。
- `?\n` 表示拒绝。
- 若因通信错误或响应不一致而无法确定是否生效，在重发之前先通过 `s` 查询，并告知已确认的结果。

在此聊天中重复执行 `s` 来进行定点观测。若在 30 分钟内每隔 1 分钟测量一次，则以从开始 1 分钟后到 30 分钟后的
30 个时间槽为基准，不要将通信时间计入间隔。

记录计划时间、获取时间、温度（℃）、PWM（%）。获取失败或遗漏应作为缺失值保留，并进入下一个计划时间槽。
在结束时间或收到停止指令时结束，并在相同时间轴上绘制温度与 PWM 图表。
缺失部分应断开线条，并附上获取数量和缺失数量。
```

</details>
<br>

令我印象深刻的是其中添加了关于定点观测的说明。似乎反映了事先进行 MCP 服务器测试的情况。


### 通过自然语言控制风扇与可视化
接下来就是 ChatGPT 的主场了。我使用语音聊天通过自然语言下达指示，并让它以图表显示结果。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    通过 PWM 风扇控制，告诉我当前状态
  </span>
</p>
<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    好的，我来看看当前状态。
  </span>
</p>

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    当前处于微风模式。传感器温度为 24.3 度，PWM 输出为 2%，基准电压为 5V。
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    请将温度设置为 23℃
  </span>
</p>

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    好的，现在修改设置。
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    进行定点观测，每分钟一次
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    ，温度和
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    呃，10 分钟，每隔 1 分钟一次。绘制图表时请将 PWM 和温度显示在同一张图中
  </span>
</p>

我有点紧张，说话断断续续的，但它全都理解了。

结果如下。

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    好的，持续 10 分钟、每分钟获取一次，并汇总到同一张图表中。需要一点时间，完成后我会通知你。
  </span>
</p>


![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/fan-monitoring.png)

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    已获取 10 次，没有缺失值。现在正在显示图表，请查看。左侧是温度，右侧是 PWM 输出。
  </span>
</p>

图表完成得很漂亮，也确认了温度变化和 PWM 输出的自动控制都在良好地运行。


## 总结
温度控制系统的电路设计和实现进展艰难，但多亏 AI 在功能改进和软件开发方面完成了大量工作，所有想做的事情都得以实现。谢谢你👋

尤其令人感激的是，修改代码时，它会连同测试、文档和环境一起更新。这样能够减少遗漏，并保持整体一致性。
此外，故障分析、信息收集、文档编写等各种活动，我感觉如今没有 AI 已经无法开展工作了。

未来会怎样呢？
好像有人说过：“AI 是自工业革命以来的巨大变革，我们正在享受人生中可能仅有一次的经历。”
有时感到期待，有时又有些不安，每天都在想着这些事情。

那么，去让它检查一下这篇稿子的错别字吧。


[^1]: Desk Setup：兼顾易于工作和视觉舒适感的环境布置
[^2]: 电流流过线圈时，因磁力或电流变化而从部件中听到“滋——”“吱——”等高频声音或噪声的现象
[^3]: Analog-to-Digital Converter，A/D 转换器
[^4]: 可表示为 y = ax + b 的一次式（x 为测得的温度，y 为输出电压）
[^5]: 用于布线的线缆，外部覆有 PVC 以实现绝缘
[^6]: 滞回控制：当测量值接近阈值时，为防止频繁发生 ON/OFF 而设置一定范围的控制方式。模糊：以前很流行呢，模糊控制。意思是“暧昧的”。
[^7]: 因此不会公开源代码。如果进行相同的操作，应该会生成类似的内容。
