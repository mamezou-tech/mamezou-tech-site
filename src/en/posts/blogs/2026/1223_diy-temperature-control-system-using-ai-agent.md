---
title: I DIYed a Docking Station Temperature Control System Using AI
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
This is the Day 23 article of the [Mamezou Developer Site Advent Calendar 2026](/events/advent-calendar/2026/).

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/ds_overview.jpg)

## Motivation for Developing a Docking Station Temperature Control System
Before I knew it, it was already Christmas season. This year went by fast. So, I would like to announce my best buy of 2026.

It is... the [CalDigit TS4 Docking Station](https://www.caldigit.com/ja/thunderbolt-station-4-ja/).

With a single Thunderbolt USB-C cable, my laptop can connect to all peripherals.

- Connects two monitors (one of them receives both power and video through a single USB-C cable)
- Supplies 98W of power, eliminating the need for a power adapter
- Keeps the desktop tidy (most ports are on the back)
- Includes a LAN port (directly connected to a secondary development PC)
- USB ports are linked to the laptop's power state (subtly convenient)
- Quiet (important)
- Can also charge through USB PD

:::info
It has no HDMI port, so you can connect only monitors that support Thunderbolt 4 / USB4 or DisplayPort.
:::

To carry the laptop around, I only need to unplug one cable. It has an incredible number of ports, making PC work extremely comfortable.

It is subtle and not essential, but it contributes greatly to my desk setup[^1].
However, since my keyboard is wired, I need to switch it manually 😢

What concerns me is the heat generation. The aluminum enclosure also serves as a heat sink, so it cannot be helped that it gets hot.

So, as a way of saying “thank you as always,” I decided to DIY a temperature control system using a cooling fan.

## Component Selection
As always, I looked for inexpensive components with good value for money. Just researching various sites is enjoyable, but my usual pattern is finding something better after buying something. Or sometimes I realize that I had already bought it and forgotten about it—also a common occurrence.

### PWM-Controlled Cooling Fan
This is the cooling fan I purchased.

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/cooling_fan.jpg)

- 4-pin, PWM-controlled, 12V operation
- The fan rotates with 25 kHz PWM
- Very thin at 12 mm (its overall size is also nearly the same as the docking station)
- Low rotational speed of 500–1800 rpm and quiet operation (it still has airflow because of its many blades)
- Inexpensive (purchased from [AliExpress](https://ja.aliexpress.com/item/1005010050904041.html))

:::info
For safety, a fan guard is attached to the back of the fan, adding approximately 5 mm of thickness.
:::

Since a light breeze over the aluminum enclosure is sufficient, this fan—with its airflow even at low speeds—was a perfect fit.

I planned to raise the docking station using approximately 30 mm-high wooden stands and send air upward from below with the fan. I also planned to attach a universal board for temperature control to the side of the stands.

### Step-Up DC-DC Converter
The cooling fan runs on 12V, but I wanted to power it easily from USB. Using USB PD would be troublesome, so I decided to raise the voltage from standard USB 1.x/2.0 (5V/500mA) to 12V. I chose a step-up module using the `MT3608`.

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/mt3608.jpg)

The U1 in the photo is the `MT3608`. Turning the adjustment screw at the upper-right of the blue rectangle changes the output voltage.

- Supports DC input voltages from 2V to 24V
- Includes a USB input terminal (depending on the module)
- Output voltage is adjustable from the input voltage up to 28V
- Maximum output current of 2A
- 93% conversion efficiency
- Inexpensive (around 100 yen each on [Amazon](https://www.amazon.co.jp/mt3608/s?k=mt3608))

As insurance, I also bought another, smaller step-up DC-DC converter, but I could not use it because of coil whine[^2] and insufficient power.

### Temperature Sensor
I used a `TMP36` that came with an Arduino development kit I bought long ago. It is a sensor that outputs a voltage according to temperature.

The microcontroller converts this voltage to a digital value using an ADC[^3]. To reduce measurement errors, the software averages multiple measurements.

- Outputs 0.75V at 25°C and 1.0V at 50°C (linear[^4])
- Since 10mV represents 1°C, **measurement values will not be stable if the 5V reference voltage fluctuates**
- Fairly expensive ([Akizuki Denshi](https://akizukidenshi.com/catalog/g/g114188/))

## Hardware Development

### Circuit Design
I drew the circuit diagram using the easy-to-use [BSch3V](https://www.suigyodo.com/online/schsoft.htm).

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/circuit.png)

Dividing the circuit by module made it easier to draw and understand.

It really is better to separate the logical structure (circuit and wiring connections) from the physical structure (physical wiring).

I assembled the resistors `R` and capacitors `C` used for `serial communication`, the `step-up module`, and `microcontroller control` according to the descriptions in the datasheets and module manuals.

I improved the circuits for the `PWM fan` and `temperature sensor` based on AI advice (described later).

### Board Design
To keep the height low, I used a horizontally long layout for the board. I designed the wiring by drawing with the layer feature in `BSch3V`. It only needs to make sense to me.

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/circuit_simple.png)

- Considered symmetry and orientation
- Laid out the components to avoid wire crossings as much as possible
- Packed everything into a small area

:::info
This is the wiring diagram before improvements, so it does not match the circuit diagram.
:::

### Board Assembly
No matter what I do, wires end up crossing. I used every possible trick: routing wires around obstacles, sending them to the rear side, using jumper wires[^5], airborne wiring, and insulation sheets. Once soldered, components are difficult to remove, and the appearance gets worse, so I want to get it right in one attempt. It takes time because I simulate everything repeatedly—or put it off because I cannot get motivated.

Components are mounted on the front side, and wiring is done on the back side. Since the wiring diagram I drew is viewed from the front, I solder while looking at a mirrored version of the image.

Front side:

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/universal_board_front.jpg)

- The front is clean and orderly
- The edges are chamfered
- The temperature sensor wires are neatly bundled with heat-shrink tubing and made removable
- The 4-pin connector is colored with a marker to avoid confusing GND and power

Back side:

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/universal_board_backside.jpg)

- The back is far from ideal. This is reality
- This was after adding capacitors and resistors and performing bypass surgery based on AI improvement suggestions
- Areas where wires cross use insulation sheets to create two layers

### Final Form
I put the docking station on wooden stands and attached the completed temperature control board to their side.

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/side_mounted.jpg)

- PWM wiring for fan control
    - 4 pins (the rotational-speed sensing terminal is unused)
- Temperature sensor cable
    - Heat-shrink tubing (3 wires)
- Serial communication wiring
    - 4 pins (the power terminal is unused)
    - A USB-to-serial converter is connected beyond it
- USB-C slot
    - Supplies 5V power

The step-up module in the center raises 5V to 12V and supplies power to the fan. The black component slightly to the right of center is the ATtiny13A.

For an overview of the ATtiny13A, PWM control (high-speed PWM waveform generation), and serial communication, please see my past articles.

@[og](https://developer.mamezou-tech.com/blogs/2025/03/28/ir-remote-control-with-attiny13a_epi1/)

@[og](https://developer.mamezou-tech.com/blogs/2025/03/28/ir-remote-control-with-attiny13a_epi2/)

I then placed the docking station on it and combined them—docked them. Now this is a true docking station 😁

The result, with the temperature sensor forcibly attached to the enclosure, is shown in the [opening photo](#ds_overview).

### Connecting Ports to the Docking Station
I connected a 5V power supply leading to USB-C and a USB-to-serial converter to the two USB-A ports on the back of the docking station.

In addition, a LAN cable, Thunderbolt cable connected to the PC, and two external monitors are connected.

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/ds_backside.jpg)

The temperature sensor is attached at the upper right. I glued the wire portion of the temperature sensor using [Shoe Goo (shoe repair material)](https://www.shoegoo.co.jp/). Unlike adhesive, it is synthetic rubber, so it should probably peel off cleanly 💦 I used an insulation sheet to keep the sensor section in close contact with the aluminum body.

The center has uneven surfaces, so it could not be mounted there. According to the “hand sensor” (how it felt by hand), I did not notice much temperature difference between the center and the edge, so I chose the edge.

## AI-Driven Software Development
For software development, I relied entirely on AI (OpenAI Codex using the GPT-6.2 Astra model).

I described how I wanted it to behave in AGENTS.md. Some of the content was based on information from the internet.

<details>
<summary>AGENTS.md (click to view the full text)</summary>

```markdown:AGENTS.md
# AGENTS.md

## General
- When writing text intended for humans to read (comments, commit messages, replies to prompts, and so on), use as few words as possible.
- Choose every word carefully and keep the amount of writing to a strictly minimal level.
- State the key points concisely. “Less is better.”
- Avoid superlative expressions and praise.
- Do not say things such as “You are absolutely right.”
- Convey cold, unyielding facts.

## Environment
- Restrict the generation of input/output data that Codex itself uses for testing to the `agent_work` folder one level above, and manage it in folders for testing
- Do not edit or delete files in the backup or reference folders
- The microcontroller is ATtiny13A, runs at 1.2MHz and 3–5V, with BOD disabled
- Implement in C/C++
- Simpler code is better
- Write code that reduces data size
- Write code that operates with low power consumption by using interrupt control
- Write code that operates quickly

## Planning and Design
- Before adding, deleting, or modifying code, confirm with the user how it will be done
- The design must be simple for humans
- The implementation must be simple for humans
- When making something robust, explain the reason to the user and confirm whether to apply it
- Represent values that may change or values defined by specifications as constants with meaningful names.
- Keep code indentation to a minimum.
- Actively use early return and continue.
- Keep function names short. Make them fewer than 30 characters.
- When implementing functionality, strive to keep the number of changed lines as small as possible.

## Coding Rules
- Do not use the Arduino API
- Do not define a main() function; implement setup() and loop()
- Always enclose if, while, and similar statements in {} even if their body is one line
- Use UTF-8 character encoding
- Use CRLF line endings
- Do not use literals (magic numbers) in code; use constants whenever possible
    - If the meaning of the constant is a calculation or unit conversion, describe the formula in a comment
- Use the BasicSerial3 library for debug input/output
    - This file must not be edited

## Comments and API References
- Since register configuration is difficult in setup(), document the meaning and configuration of registers in comments as well
- Write comments for each cohesive block of processing within functions
- Document arguments and return values for global variables, local variables, functions, and so on
- If a comment or API description is one line, no period is necessary
- When using `() parentheses` in comments or APIs, use `(comment)` rather than `（comment）`
```

</details>
<br>

Before asking AI, I individually wrote code for fan control, serial communication, and temperature measurement, then confirmed that the circuit worked. I compiled the knowledge gained there into a specification and gave it to the AI.

In reality, I added features little by little. The following is the final version of the specification.

<details>
<summary>spec.md (click to view the full text)</summary>

```markdown:spec.md
# PwmFanControl Specification

## Hardware Specifications
- The microcontroller shall be an ATtiny13A
- The operating clock of the microcontroller shall be 1.2MHz (the fuse is configured)
- Refer to `circuit.png` for the circuit

## Operational Specifications
- Set the TOP value for PWM control to 46 (25kHz)
- UART communication must be possible, using `<BasicSerial3.h>`
    - Use PB3 (pin 2), switching between IN and OUT
    - Control must be changeable by receiving commands from outside
    - The current status must be output upon receiving commands from outside
- There are a `temperature control mode` and a `speed control mode`
- In `temperature control mode`, adjust the fan speed so that the temperature measured by the TMP36 temperature sensor stays at the specified temperature
    - The selectable temperature range shall be 20°C to 40°C
    - Because the temperature sensor value is strongly affected by power supply voltage and PWM noise, calculate the ADC value using the following procedure
        - Calculate a simple average of 47 free-running measurements, perform this five times, and use the average of those values as the current temperature
    - The PWM duty ratio shall be controllable in the range from 1/TOP value to TOP value/2
    - Use hysteresis control and accommodate fuzzy behavior
    - When entering `temperature control mode`, repeat three times the operation of turning on the LED for a long time and then turning it off
- In `speed control mode`, select one of three modes and set the fan speed
    - The modes in `speed control mode` and PWM control are as follows (the duty ratio shall be approximately 33% at maximum, with no high-speed rotation)
    - When the button is pressed, switch to speed control and round-robin through the modes
    - When the button is pressed, blink the LED when the mode changes so that the selected mode can be identified

| Mode | Description | PWM Control (OCR0B Value) | Duty Ratio | LED Blink Operation |
|------|----|----------------|---------------|------------------|
|  0   | Gentle breeze | 1 | 1/TOP value (approximately 2%) | Long on, then off |
|  1   | Low airflow | 6 | 6/TOP value (approximately 15%) | Briefly blink once |
|  2   | Medium airflow | 15 | 15/TOP value (approximately 33%) | Briefly blink twice |

- The initial state when the microcontroller is powered on shall be `temperature control mode`, controlling the temperature to remain at or below 25°C
    - At startup, maintain an 80% duty ratio for approximately 3 seconds, then lower it to the temperature-control range over approximately 3 seconds
    - Do not use EEPROM

- Use intermittent operation or sleep mode, and wake from sleep to process when button operation or UART communication occurs

## Communication Settings

- 9600bps, 8N1 (8 data bits, no parity, 1 stop bit)
- Half-duplex UART sharing PB3 (pin 2) for transmission and reception
- Send one ASCII line at a time, and send the next line after receiving a response

The input line ending is either LF (`\n`), CR (`\r`), or CRLF (`\r\n`). CRLF sends two bytes consecutively. The response line ending is LF.

## Commands
Command send/receive format for serial communication

| Input (excluding newline) | Operation | Response Example |
| --- | --- | --- |
| `s0` | Switch to `speed control mode` and set mode 0 (gentle breeze) | `s0\n` |
| `s1` | Switch to `speed control mode` and set mode 1 (low airflow) | `s1\n` |
| `s2` | Switch to `speed control mode` and set mode 2 (medium airflow) | `s2\n` |
| `t24`| Switch to `temperature control mode` and maintain at or below the specified temperature. Specify an integer temperature from 20 to 40 | `t24\n` |
| `1`–`99` | Calculate the average of 47 samples the specified number of times and return them separated by commas | `3` → `253,254,253\n` |
| `v<voltage>` | Set the reference voltage as a decimal integer from 4500 to 5500mV. Input example: `v4500` | `v4500\n` |
| `s` | Return the current control mode (s, t), the configured temperature or mode number, sensor temperature (the average of values obtained by calculating the simple average of 47 free-running measurements five times), duty ratio (integer %), and reference voltage setting | `s1,253,15%,v4500\n`, `s2,253,33%,v4500\n`, `t28,253,43%,v5050\n` |
| `` | If only a newline is provided, execute `s` | Same as `s` |

The reference voltage after restart shall be 5000mV. Return `?\n` for out-of-range values and unsupported commands.
```

</details>
<br>

From here, it was incredibly fast. Although I spent hours creating the circuit diagram and specification, I think the AI completed it in around 10 to 20 minutes.

```text
- Use hysteresis control and accommodate fuzzy behavior
```

The most important temperature control algorithm[^6] was too troublesome to think through, so I delegated it using vague words. It implemented it without a single complaint.

At this point, I had a question.

**The ATtiny13A program size limit is 1,024 bytes.**

<font color="#ff0000">I thought it would be impossible to fit this much functionality in it, but how did it accomplish that?</font>

At first, it was approximately 700 bytes. The size increased every time I added a feature, and when I thought, “The next one will exceed the limit,” I got a compilation error exactly as expected. Then the AI generated more than 100 patterns of test code, compiled them, and began comparing their sizes.

1. First, it proposed reducing strings, and I approved it
1. Next, it proposed stopping log output, and I approved it
1. Next, it generated code such as `static __attribute__((noinline)) void print_temp(uint16_t mv)` to prevent the compiler from inlining functions
1. It also converted division and other operations into shifts, performing tricky optimizations such as using `(x << 3) + (x << 1)` to multiply x by 10
1. Finally, it used inline assembly in various places

It works according to the specification, but once it is optimized to this extent, I can no longer read the code myself[^7]. I decided to leave implementation to the AI, verify the meaning of the code through chat, and modify the specification when I want to make changes.

## Measures to Stabilize Temperature Sensor Measurements
With the initial circuit, the temperature fluctuated by several degrees each time I measured it, so I could not control the fan. I consulted the AI and took the following measures.

### Hardware Problems and Countermeasures

- Running the PWM fan lowered the reference voltage, causing errors in temperature sensor measurements, so I changed the power supply from the USB-to-serial converter to a USB power supply with more power capacity
- Since continuously measuring temperature with the sensor could result in differences of more than 3°C, I added an RC low-pass filter using a resistor and ceramic capacitor
- Since the PWM fan introduced high-frequency noise, I added a ceramic capacitor and electrolytic capacitor as bypass capacitors
- Wired the PWM fan GND separately from the other connections

### Software Problems and Countermeasures

- Since ADC errors occur when the reference voltage drops, I made the reference voltage used for temperature calculations configurable
- Used ADC in free-running (continuous conversion) mode to calculate a simple average, repeated this five times, and used the average of those values as the current temperature
- Limited the PWM fan duty ratio to a maximum of 50% (100% means full speed) to reduce power consumption

## Turning It into Smart Home Hardware Through AI Integration
Now that I had a working device, I tried even more things with AI.

### Developing a Web-Based Serial Communication Terminal
To verify serial communication, terminal software such as `Tera Term` is necessary. However, modern browsers provide the Web Serial API, which allows JavaScript to directly read from and write to serial ports and devices that emulate serial communication through USB or Bluetooth.

So I had AI create a simple web-based serial communication terminal service with limited configuration features. I gave detailed instructions based on the behavior of `Tera Term`, including operational specifications, layout, cursor blink timing, and more. I lost the specification, but I also had it create a guide, so I think it could recreate the same thing if I gave it that guide again.

- [Repository](https://github.com/shuji-morimoto/serial-terminal)
- [Try it: Web-Based Serial Communication Terminal (GitHub Pages)](https://shuji-morimoto.github.io/serial-terminal/serial-terminal.html)
    - To use it, a USB-to-serial converter or similar device must be connected to the local PC
- [Guide](https://shuji-morimoto.github.io/serial-terminal/serial-terminal-guide_jp.html)
- [Guide](https://shuji-morimoto.github.io/serial-terminal/serial-terminal-guide.html)

### Turning It into an MCP Server
I had it create an MCP server so I could control the fan from ChatGPT.

There are mainly two methods of starting an MCP server.

| Method | Startup Method | Characteristics |
|--|--|--|
| stdio method | Started by the MCP client as needed | Suitable for local connections |
| HTTP method | Usually starts the server separately | Suitable for always-on operation and multiple client connections |

Since I was connecting to a local device, the stdio method was the only choice.

After repeatedly asking questions and receiving answers, I finally gave it the following instructions.

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    I want to configure the temperature using natural language and also perform continuous automatic control.<br>
    Propose a configuration of MCP, Skill, resident program, and ATtiny13A.
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Build an MCP server in Python that supports the commands in [spec.md](/path/to/spec.md).<br>
    Use stdio for input and output.
  </span>
</p>

This is the Python script it created.

<details>
<summary>server.py (click to view the full text)</summary>

```python:server.py
"""A stdio MCP server for operating an ATTINY13A PWM fan"""

import argparse
import re
from threading import Lock

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from serial import EIGHTBITS, PARITY_NONE, STOPBITS_ONE, Serial, SerialException

BAUD_RATE = 9600
UART_TIMEOUT = 3.0  # seconds
MAX_REPLY_BYTES = 99 * (4 + 1)  # 99 entries × (4 temperature characters + delimiter or LF)
COMMAND = re.compile(
    r"s[0-2]?|t(?:[23][0-9]|40)|[1-9][0-9]?|"
    r"v(?:4[5-9][0-9]{2}|5[0-4][0-9]{2}|5500)"
)


def exchange(port: str, payload: bytes, echo: bool) -> str:
    """Send payload to port and return the response excluding transmitted data if echo is enabled"""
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
            uart.write(payload)  # Send CRLF in a single write as well
            if echo and uart.read(len(payload)) != payload:
                raise ToolError("Unable to confirm an echo of the transmitted data over UART")
            reply = uart.read_until(size=MAX_REPLY_BYTES)
    except SerialException as error:
        raise ToolError(f"UART communication with {port} failed: {error}") from error

    if not reply.endswith(b"\n"):
        raise ToolError("Did not receive a response from UART ending in LF")
    try:
        return reply.decode("ascii")
    except UnicodeDecodeError as error:
        raise ToolError("The UART response is not ASCII") from error


def create_server(port: str, echo: bool) -> MCPServer:
    """Return an MCP server using port and echo settings"""
    server = MCPServer("pwm-fan-control")
    uart_lock = Lock()

    @server.tool(structured_output=False)
    def pwm_fan_control(command: str = "") -> str:
        """Send one line of an ASCII command to the fan and return the response including its trailing LF

        s0–s2 configure speed; t20–t40 configure the target temperature (°C);
        1–99 specify the number of temperature measurements; v4500–v5500 configure
        the reference voltage (mV). s or an empty string queries the status.
        Sensor temperature in responses is in 0.1°C units.
        The line ending may be omitted, LF, CR, or CRLF. Invalid commands respond with ? and LF.
        """
        body = command.removesuffix("\n").removesuffix("\r")
        if body and not COMMAND.fullmatch(body):
            return "?\n"

        payload = command.encode("ascii")
        if command == body:
            payload += b"\n"

        # For half-duplex UART, send the next request after the response has finished
        with uart_lock:
            return exchange(port, payload, echo)

    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", required=True, help="Serial port of the physical device (example: COM8)")
    parser.add_argument("--echo", action="store_true", help="Exclude UART transmission echo")
    args = parser.parse_args()
    create_server(args.port, args.echo).run(transport="stdio")
```

</details>
<br>

This script validates input with regular expressions and sends commands to the microcontroller. The caller is responsible for converting natural language into commands.

Next was registering the MCP server.

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    How do I install the MCP server I created into the desktop version of ChatGPT?
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Register it in Codex on ChatGPT Desktop using that procedure,<br>
    and verify that the COM8 status query `s` works with `pwm_fan_control`.
  </span>
</p>

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/mcp_settings.png)

In no time, the MCP server was created and registered.

### Creating a Skill
Finally, I gave the following three items to the AI and had it compile the MCP server operation procedures, rules, and tool integration methods into a Skill.

- Specification
- Source code
- MCP server source code

<details>
<summary>SKILL.md (click to view the full text)</summary>

```markdown:SKILL.md
---
name: pwm-fan-control
description: Operate and monitor an ATtiny13A PWM fan through MCP. Use for status queries, speed switching such as gentle breeze mode, changing the target temperature and reference voltage, fixed-interval logging and graphing of temperature and PWM output.
---

# PWM Fan Control

Pass ASCII commands one line at a time to `pwm_fan_control` of MCP `pwm-fan-control` in the form `{"command":"s"}`.
The input newline may be omitted, and responses end with LF. Send the next command after receiving the response.

| Type | Input | Meaning |
| --- | --- | --- |
| Query | `s`, empty string, or omitted argument | Control setting, sensor temperature, PWM duty ratio, and reference voltage, in that order |
| Measurement | `1`–`99` | Retrieve only temperature for the specified number of measurements, separated by commas. Each value is an average of 47 samples |
| Change | `s0`, `s1`, `s2` | Switch to speed control. In order: gentle breeze, low airflow, medium airflow |
| Change | `t20`–`t40` | Switch to temperature control. The target is an integer °C value |
| Change | `v4500`–`v5500` | Set the reference voltage in integer mV |

- The status response `s0,253,2%,v4500\n` means gentle breeze, 25.3°C, PWM 2%, and reference voltage 4500mV.
- Divide the signed integer temperature by 10. If it begins with `t24`, the target is 24°C.

- Change only the settings specified in the request.
- Confirm that the change response matches the transmitted command, and verify the setting with `s`.
- For gentle breeze, confirm `s0` and PWM 2%.
- `?\n` means rejection.
- If application is uncertain due to a communication error or response mismatch, query with `s` before retransmitting, then report the confirmed result.

Perform fixed-interval observation by repeating `s` within this chat. When measuring at one-minute intervals for 30 minutes, use
30 slots from one minute after the start through 30 minutes after the start as the reference, and do not include communication time in the interval.

Record scheduled time, acquisition time, temperature (°C), and PWM (%). Keep acquisition failures or missed samples as missing values and proceed to the next scheduled slot.
Finish at the end time or when instructed to stop, then graph temperature and PWM on the same time axis.
Break lines at missing-value sections, and include the number of acquired measurements and missing measurements.
```

</details>
<br>

I was impressed that it added explanations about fixed-interval observation. It seems that the MCP server testing I had done in advance was reflected in it.

### Natural-Language Fan Control and Visualization
After that, it was ChatGPT’s time to shine. I gave instructions in natural language through voice chat and had it display the results in a graph.

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Tell me the current status of PWM fan control.
  </span>
</p>
<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Sure, I’ll check the current status.
  </span>
</p>

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    It is currently in gentle breeze mode. The sensor temperature is 24.3 degrees, PWM output is 2 percent, and the reference voltage is 5 volts.
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Please set the temperature to 23°C.
  </span>
</p>

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Understood, I’ll change the setting.
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Using fixed-interval observation, every minute
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    , temperature and
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Umm, for 10 minutes, please use one-minute intervals. When graphing, display PWM and temperature on the same graph.
  </span>
</p>

I was a little nervous and my words were interrupted, but it understood everything.

Here is the result.

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    Understood. I’ll collect data every minute for 10 minutes and put it together on the same graph. It will take a little while, so I’ll let you know when it is finished.
  </span>
</p>

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/fan-monitoring.png)

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    I collected all 10 measurements, with no missing values. The graph is now displayed, so please take a look. Temperature is on the left, and PWM output is on the right.
  </span>
</p>

The graph came out beautifully, and I was able to confirm that both the temperature changes and the automatic PWM output control were working nicely.

## Conclusion
The circuit design and implementation of the temperature control system were difficult, but thanks to the major work AI did in feature improvements and software development, I was able to achieve everything I wanted. Thank you 👋

What I especially appreciate is that when it fixes code, it also updates the tests, documentation, and environment. This reduces missed changes and maintains overall consistency.

Also, for various activities such as defect analysis, information gathering, and documentation, I feel that work is no longer possible without AI.

What will happen from here?

Did someone say, “AI is a transformation as significant as the Industrial Revolution, and we are experiencing something that may happen only once in a lifetime”?

Every day, I think about things like that—sometimes with excitement, and sometimes with a little anxiety.

Now then, I should have it check this draft for typos.

[^1]: Desk Setup: Creating an environment that balances ease of work and visual comfort
[^2]: A phenomenon in which high-pitched sounds or noise such as “buzzing” or “whining” can be heard from components due to magnetism or changes in current when current flows through a coil
[^3]: Analog-to-Digital Converter, A/D converter
[^4]: It is represented by a linear equation, y = ax + b (where x is the measured temperature and y is the output voltage)
[^5]: Cable for wiring, covered with PVC for insulation
[^6]: Hysteresis control: A control method that provides a margin to prevent frequent ON/OFF switching when measured values are near a threshold. Fuzzy: Fuzzy control was popular long ago. It means “ambiguous.”
[^7]: Therefore, I will not publish the source code. It should generate something similar if you do the same thing.
