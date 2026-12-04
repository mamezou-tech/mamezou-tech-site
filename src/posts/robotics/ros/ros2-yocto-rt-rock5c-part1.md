---
title: ROS 2の1ms周期の制御を、ROCK 5CのUbuntuとYoctoで測って分かった6つのこと
author: maruyama-tomotaka
date: 2026-12-18
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags: [ROS2, Yocto, リアルタイム, ubuntu, advent2026]
---

本記事は[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/)第18日目の記事です。

初投稿です。

:::alert
本記事で使ったROCK 5Cは海外からの輸入品で、Wi-FiとBluetoothの無線モジュールに技適（技術基準適合証明）のマークがありませんでした。
日本国内で技適マークの無い無線機器から電波を出すと、電波法に違反するおそれがあります。
本記事では、無線を使えない状態にしてから検証しました。
:::

## TL;DR

**主な結果**

- ROCK 5CのUbuntuでは、負荷をかけると、優先度を付けてもROS 2タイマの周期のずれの最大が2ms台になる回がありました。
  本記事の基準（ずれの最大が1ms未満）は満たしません
- Yoctoで組むと、ずれの最大は、標準のカーネルで149〜162µs、PREEMPT_RTのカーネルで99.3〜110µsでした

**興味深かった発見**

- PREEMPT_RTでも、優先度を付けなければms単位のずれが出た
- Ubuntuのカーネルの起床遅れの9ms台は、負荷の`stress-ng`が呼ぶmadviseが作っていた
- PREEMPT_RTの差は、ROS 2の通信の遅れには出なかった
- CPUを隔離すると起床遅れは5µsまで下がったが、ROS 2タイマのずれは下がらなかった
- 負荷をかけないほうが、大きな遅れが出ることがあった
- メモリを固定する`mlockall`が、ROS 2経由の最初の応答を約1ms遅らせていた

## 1. はじめに

本記事は、UbuntuでROS 2を使っていて制御周期のずれが気になる人と、Ubuntuで済ませるかYoctoやPREEMPT_RTで組むかを決める人に向けた記事です。
前提知識は、Linuxのコマンド操作とROS 2の基本（ノード、トピック、タイマ）です。

ROS 2を使うなら、多くの場合Ubuntu Serverを選びます。
ROS 2 JazzyのTier 1のOSのうち、aptで入れられるのはUbuntu 24.04だけです（[REP 2000](https://www.ros.org/reps/rep-2000.html)）。
そこで、次の疑問が浮かびました。

「Ubuntu Serverの上で、ROS 2のノードを1ms周期で動かしたとき、ずれの最大はどの程度になるのか」

優先度を付けたときに、ROS 2タイマの周期のずれの最大が1msを下回るかどうかを、判定の基準にしました。
ずれは、隣り合う2回のコールバックの間隔と、規定の周期1msとの差の絶対値です。
[図1-1](#fig-1-1)に、1ms周期の制御の流れと、このずれが測る範囲を示します。

![1ms周期の制御では、周期ごとに起きるまでのずれと、入力・演算・出力の処理が1msの枠を分け合い、ずれが大きい周期では残りの待ちが縮む。本記事の測定のノードは、コールバックで時刻を記録し、隣り合う2回の間隔と1msとの差をずれとして測る](/img/robotics/ros/ros2-yocto-rt-period-timeline.png)
*<a id="fig-1-1"></a>図1-1　1ms周期の制御の流れと、本記事のタイマのずれが測る範囲（値は実測ではない）*

本記事では、3つのOSを測った主な結果と、測る中で見つけた6つの発見を紹介します。
Yoctoのイメージの作り方と測定の条件の詳細は、第二弾以降にまとめる予定です。

本記事に出てくるLinuxの用語です。

| 用語 | 意味 |
|---|---|
| <span style="white-space: nowrap">Yocto</span> | 組込み機器向けのLinuxのイメージを、ソースからビルドして作る仕組み |
| <span style="white-space: nowrap">ユーザー空間</span> | アプリケーション（ROS 2のノードなど）が動く領域。<br>カーネルが動く領域（カーネル空間）とは分かれている |
| <span style="white-space: nowrap">システムコール</span> | ユーザー空間のプロセスが、カーネルに処理を頼む入口 |
| <span style="white-space: nowrap">プリエンプション</span> | 動いているタスクを途中で中断して、優先度の高いタスクに切り替えること |
| <span style="white-space: nowrap">PREEMPT_RT</span> | カーネルの処理のほとんどを中断できるようにする、カーネルの設定 |
| <span style="white-space: nowrap">SCHED_FIFO</span> | 優先度の高いタスクから動かすスケジューリングの方式。<br>本記事の「優先度あり」で使う |
| <span style="white-space: nowrap">SCHED_OTHER</span> | Linuxの既定のスケジューリングの方式。<br>タスクどうしでCPUの時間を分け合う。<br>本記事の「優先度なし」 |
| <span style="white-space: nowrap">起床遅れ</span> | タイマの時刻から、待っていたタスクが実際に動き出すまでの時間 |
| <span style="white-space: nowrap">cyclictest</span> | 起床遅れを測る定番のツール |
| <span style="white-space: nowrap">トレース</span> | カーネルの中で起きたこと（タスクの切り替え、関数の呼び出しなど）を時刻付きで記録すること |
| <span style="white-space: nowrap">madvise</span> | メモリの使い方をカーネルに伝えるシステムコール |
| <span style="white-space: nowrap">mlockall</span> | プロセスのメモリを物理メモリに固定する関数 |
| <span style="white-space: nowrap">CPUの隔離</span> | 特定のCPUに、ふだんのタスクと割り込みを回さないようにすること |
| <span style="white-space: nowrap">fair server</span> | 優先度ありのタスクがCPUを使い続けても、優先度なしのタスクが動ける時間を取っておくカーネルの仕組み |
| <span style="white-space: nowrap">glibcとアリーナ</span> | glibcはC言語の標準ライブラリ。<br>アリーナは、glibcが`malloc`でメモリを切り出す元の領域 |

## 2. 測り方

### 2.1 比べた3つのOS

AliExpressの独身の日セールで、Radxaの[ROCK 5C](https://docs.radxa.com/en/rock5/rock5c)（SoCはRockchipのRK3588S、メモリ4GB）を購入しました（[図2-1](#fig-2-1)）。

![購入したROCK 5C](/img/robotics/ros/ros2-yocto-rt-rock5c-board.jpg)
*<a id="fig-2-1"></a>図2-1　購入したROCK 5C（4GB版）*

ところが、Radxaの[公式のOS](https://docs.radxa.com/en/rock5/rock5c/download)にUbuntuは無く、使えるのはコミュニティの[ubuntu-rockchip](https://github.com/Joshua-Riek/ubuntu-rockchip)だけでした。
（困ったなぁ…）
このイメージにはPREEMPT_RTのカーネルを入れる手段が無く、プロジェクトも2026-04-29にアーカイブされています。
カーネルの更新も、[PPA](https://launchpad.net/~jjriek/+archive/ubuntu/rockchip)で2024-09-29に出た`6.1.0-1026`が最後です（2026-12-03に確認）。

そこで、比べる相手として、[Yocto](https://www.yoctoproject.org/)で標準カーネルとPREEMPT_RTカーネルのイメージを組みました。
ROS 2は、どれもJazzyです。
Yoctoはカーネルを含めてソースからイメージをビルドするので、初回のビルドに数時間かかりますが、カーネルの更新も自分で取り込めます。
Yocto RTは、Yocto標準のカーネルの設定に`CONFIG_PREEMPT_RT=y`を足しただけのものです。
3つのOSの違いを[表2-1](#tbl-2-1)に示します。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-1"></a>表2-1　比べた3つのOS</em>

| OS | カーネル | プリエンプションの方式 |
|---|---|---|
| Ubuntu | ubuntu-rockchip v2.4.0（Ubuntu 24.04のServer）の<br>`6.1.0-1025-rockchip` | PREEMPT_VOLUNTARY |
| Yocto標準 | Yocto Wrynoseの<br>`linux-yocto` 6.18.52 | PREEMPT |
| Yocto RT | 同上 | PREEMPT_RT |

プリエンプションの方式は、カーネルの処理を途中で中断して、優先度の高いタスクに切り替えられる範囲の設定です。
PREEMPT_VOLUNTARYは決めた場所だけで、PREEMPTはスピンロックを持つ間などのクリティカルセクションの外で切り替えます。
PREEMPT_RTは、さらにスピンロックの多くを中断できるロックに置き換え、割り込みの処理もスレッドにして、切り替えられる範囲を広げます（[`Kconfig.preempt`](https://raw.githubusercontent.com/torvalds/linux/v6.18/kernel/Kconfig.preempt)）。

### 2.2 測った4つの指標

測った指標は次の4つです。
番号は、[図2-2](#fig-2-2)の番号と同じです。

| 指標 | 測り方 |
|---|---|
| <span style="white-space: nowrap">1. カーネルの起床遅れ</span> | [`cyclictest`](https://git.kernel.org/pub/scm/utils/rt-tests/rt-tests.git/)で、全8CPUに1スレッドずつ置く |
| <span style="white-space: nowrap">2. ROS 2タイマの周期のずれ</span> | 1ms周期のタイマを持つ自作のノードで、コールバックの時刻をボード上で記録する |
| <span style="white-space: nowrap">3. ROS 2メッセージの遅れ</span> | [`performance_test`](https://gitlab.com/ApexAI/performance_test)で、1KBのメッセージを毎秒1,000回、別のプロセスへ送る |
| <span style="white-space: nowrap">4. パルスへの応答</span> | Arduino互換機からGPIOにパルスを入れ、ROS 2のノード2つを経由して、別のGPIOで応答する |

4つの指標は、測る始まりと終わりが、ハードウェア、カーネル、ユーザー空間のどこにあるかが違います。
カーネルの起床遅れは、タイマの割り込みから、ユーザー空間の`cyclictest`が動き出すまでです。
ROS 2の2つの指標は、ユーザー空間のノードの中とノードの間で測ります（タイマの待ちやノードの間の通信は、内部でカーネルも通ります）。
パルスへの応答は、カーネルからユーザー空間を往復してピンに出るまでです。

![4つの指標が、ハードウェア、カーネル、ユーザー空間のどこからどこまでを測るかを、色付きの矢印で示した。カーネルの起床遅れはタイマ割り込みからcyclictestまで、ROS 2タイマの周期のずれはノードの中の隣り合うコールバックの間隔、ROS 2メッセージの遅れは送信のノードからDDSを経て受信のノードまで、パルスへの応答はGPIOのドライバが入力を記録してから応答のプログラムを往復してピン40に出るまで](/img/robotics/ros/ros2-yocto-rt-diagram-measure-layers.png)
*<a id="fig-2-2"></a>図2-2　4つの指標が測る範囲*

### 2.3 優先度と負荷の条件

4つの指標を、次の条件の組み合わせで測りました。

- **優先度あり**：
  SCHED_FIFOの優先度80で動かし、`mlockall`でメモリを固定する。
  SCHED_FIFOは、優先度の高いタスクから動かし、同じ優先度のタスクどうしは中断しない方式。
  優先度はプロセスに付けたので、DDSのスレッドも同じ優先度になる
- **優先度なし**：
  `ros2 run`と同じ、Linuxの既定のスケジューリング（SCHED_OTHER）
- **負荷あり**：
  `stress-ng --cpu 8 --cpu-method matrixprod --vm 2 --vm-bytes 512M --io 1`を動かし続ける
- **負荷なし**：
  `stress-ng`を動かさない

RK3588SのCPUは、CPU0〜3が省電力なCortex-A55、CPU4〜7が高性能なCortex-A76です。
ROS 2タイマのノードはCPU4に置き、ノード2つを使う測定は、送る側（入力側）をCPU4、受ける側（出力側）をCPU5に置きました。
CPUの周波数は固定し、1回5分の測定を条件ごとに2〜3回行いました。
表の値は、条件ごとに、各回の最大のうち最も小さい値と最も大きい値です。
ROS 2タイマの最初の周期は、測り始めた直後の1回だけ、1msより短い側に大きくずれることがあります。
43回の測定のうち14回は、ずれの最大がこの1周期でした。
動かし続けている間の周期のずれを比べたいので、最初の周期は除きました。
短い側にずれる理由は確かめていません。
3つのOSの比較だけで約16時間、追加の測定を含めると約26時間かかりました。
（めちゃくちゃ時間かかった…）
測定の実行と集計には、生成AIのClaude（Anthropic）を使い、数値は元のデータと照合しています。

## 3. 測って分かった6つのこと

### 3.1 優先度を付けるとYoctoだけが1msを下回った

負荷をかけたときの、ROS 2タイマの周期のずれの最大を、[表3-1](#tbl-3-1)と[図3-1](#fig-3-1)に示します。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-1"></a>表3-1　負荷ありのROS 2タイマの周期のずれの最大（最初の周期を除く）</em>

| OS | 優先度なし | 優先度あり |
|---|---|---|
| Ubuntu | 18.6〜19.4ms | 2.1〜2.3ms |
| Yocto標準 | 6.5〜13.4ms | 149〜162µs |
| Yocto RT | 14.3〜14.6ms | 99.3〜110µs |

![負荷ありでは、優先度を付けたYoctoの2つだけが、ROS 2タイマの周期のずれの最大を制御周期の1msより小さくした](/img/robotics/ros/ros2-yocto-rt-timer-jitter-max.png)
*<a id="fig-3-1"></a>図3-1　ROS 2タイマの周期のずれの最大（負荷あり、最初の周期を除く）*

優先度なしでは、PREEMPT_RTのYocto RTも14ms台でした。
優先度を付けないプロセスは、PREEMPT_RTでも、負荷のプロセスと同じようにCPUの時間を分け合います。

優先度ありで1msを下回ったのは、Yoctoの2つだけです。
Ubuntuは、表の2回のほかに別の起動で2回測り、2,366µsと255µsでした。
4回のうち3回が2ms台です。
ずれが1msを超えた周期は、Ubuntuの表の2回では1回の測定（5分間、約30万周期）ごとに2〜3周期で、Yoctoでは1周期もありませんでした。

### 3.2 Ubuntuの起床遅れの9ms台は負荷のmadviseが作っていた

優先度を付けても、Ubuntuのカーネルの起床遅れの最大は9.4〜9.5msで、Yocto標準の15〜35倍でした。
システムコールは、プロセスがカーネルに処理を頼む入口です。
madviseは、メモリの使い方をカーネルに伝えるシステムコールで、負荷の`stress-ng --vm`が[繰り返し呼びます](https://raw.githubusercontent.com/ColinIanKing/stress-ng/V0.17.06/stress-vm.c)。
呼んだプロセスに優先度が無くても、処理の間、CPUはカーネルの中で動きます。

トレースを取ると、優先度なしの`stress-ng`がmadviseの処理に9ms前後とどまり、その間、優先度80の`cyclictest`は起こされたまま待っていました（[図3-2](#fig-3-2)）。

![優先度なしのstress-ngがmadviseを呼ぶと、CPUはカーネルの中でmadviseの処理を続ける。その途中でタイマの時刻が来て優先度80のcyclictestが起こされても、madviseがCPUを返すまで動けず、起床遅れが約9msになる](/img/robotics/ros/ros2-yocto-rt-diagram-madvise.png)
*<a id="fig-3-2"></a>図3-2　Ubuntuで、madviseの処理がcyclictestを待たせるイメージ（トレースの観察を1つのCPUの上に描いたもの、長さは実測ではない）*

UbuntuのカーネルはPREEMPT_VOLUNTARYで、カーネルの中では決めた場所でしか切り替えません。
トレースで止まっていたのは、madviseの中の`swapin_walk_pmd_entry`という関数でした。
mainlineのLinux 6.1の[`mm/madvise.c`](https://raw.githubusercontent.com/torvalds/linux/v6.1/mm/madvise.c)では、この関数に切り替えの場所（`cond_resched`）がありません。
ROCK 5C用のカーネルのソースは見ていません。

負荷の中身だけを変えて、同じ起動の中で交互に測りました（[図3-3](#fig-3-3)）。

![Ubuntuでは、負荷のmadviseを止めるとカーネルの起床遅れの最大が9.3〜10.5msから1ms未満に下がった](/img/robotics/ros/ros2-yocto-rt-fig-ubuntu-madvise.png)
*<a id="fig-3-3"></a>図3-3　Ubuntu・優先度あり・負荷ありのカーネルの起床遅れの最大。
基準、`--no-madvise`、`--vm`なしを、同じ起動で交互に2回ずつ測った。
3つのOSの比較（9.4〜9.5ms）とは別の起動*

madviseを止めるだけで、起床遅れの最大は1msを下回りました。

ただし、ROS 2タイマのずれの2ms台がmadviseによるものかは、確かめられていません。
madviseを止めた2回は396µsと397µsでしたが、止めない回にも255µsの回がありました。
また、トレースで遅れを捉えたのはCortex-A55のCPU0〜3で、ROS 2タイマを測ったCPU4ではありません。
Ubuntuで足りるかどうかは、負荷やアプリケーションが、カーネルの中に長くとどまるシステムコールを呼ぶかで変わります。

### 3.3 RTカーネルの差はROS 2の通信には出なかった

優先度ありのYocto標準とYocto RTを比べると、差が出たのはカーネルに近い指標だけでした（[表3-2](#tbl-3-2)）。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-2"></a>表3-2　優先度あり・負荷ありの最大</em>

| 指標 | Yocto標準 | Yocto RT |
|---|---|---|
| カーネルの起床遅れ | 273〜622µs | 42〜54µs |
| ROS 2タイマの周期のずれ | 149〜162µs | 99.3〜110µs |
| ROS 2メッセージの遅れ | 372〜679µs | 302〜403µs |
| ROS 2経由のパルスへの応答（最初の1件を除く） | 553〜584µs | 503〜589µs |

ROS 2の通信を通る下の2つは、範囲が重なりました（メッセージの遅れの上限は、Yocto RTのほうが低めでした）。
最大が重なった理由は、最大になった応答1件の内訳を分けていないので、確かめられていません。

参考に、Yocto RTのROS 2経由の応答をトレースで区間に分けました。
2つのノードの間は、DDS（本記事ではFast DDS）が共有メモリで渡します。
受け取る側では、まず共有メモリを見るスレッドが起こされて処理し、その後に出力側のノードが起こされてコールバックを実行します。
中央値では、起こされてから走るまでの待ちは3か所で合わせて32µsで、残りの約180µsはCPUで処理している時間でした（[図3-4](#fig-3-4)）。

![ROS 2経由の応答の定常の遅れのうち、起こされてから走るまでの待ちは計32µsで、残りの計180µsはCPUを使って処理する時間](/img/robotics/ros/ros2-yocto-rt-ros-response-breakdown.png)
*<a id="fig-3-4"></a>図3-4　ROS 2経由の応答の定常の遅れの内訳（Yocto RT、優先度あり、負荷ありの、区間ごとの中央値）*

PREEMPT_RTが縮めるのは待ちのほうなので、ROS 2の通信では、RTで縮められる部分がもともと小さいと考えています。

### 3.4 CPUを隔離してもROS 2タイマのずれは下がらなかった

Yocto RTで、起動引数でCPU6・7を隔離し、負荷をCPU0〜5に寄せました。
隔離には、ふだんのタスクを置かない設定（`isolcpus`）と、割り込みを回さない設定（`irqaffinity`）を使いました。
[図3-5](#fig-3-5)は、測るプログラムをCPU6・7に置いたうえで、負荷を全CPUにかけた構成、負荷だけをCPU0〜5に寄せた構成、さらに隔離した構成の3つを比べたものです。

![CPU6・7のカーネルの起床遅れの最大は隔離で5µsに下がり、ROS 2経由の応答の先頭を除く最大は負荷をCPU0〜5に寄せた構成と隔離の両方で下がった](/img/robotics/ros/ros2-yocto-rt-fig-isolation.png)
*<a id="fig-3-5"></a>図3-5　CPUの隔離の比較（Yocto RT、優先度あり、負荷あり、測定はCPU6・7）*

CPU6・7のカーネルの起床遅れの最大は、負荷を全CPUにかけた構成の23〜24µsから5µsまで下がり、ROS 2経由の応答も約250µsになりました。
この値はCPU6・7だけの最大なので、全8CPUの最大である[表3-2](#tbl-3-2)の42〜54µsとは直接比べられません。
一方、ROS 2タイマのずれの最大は142〜166µsで、隔離していないとき（99.3〜110µs）より小さくなりませんでした。
起動も測ったCPUも違うので、隔離で悪くなったとまでは言えません。

測ったノードには15のスレッドがあり、DDSのスレッドも含めてすべて同じ優先度で、1つのCPU（CPU6）で動いていました。
同じ優先度のスレッドは互いを中断しないので、隔離しても、DDSのスレッドが動く間はコールバックが待つと考えています（トレースでは確かめていません）。
実際のシステムでは、制御のコールバックのスレッドだけに高い優先度を付けることになります。

### 3.5 負荷が無いときにms単位の外れ値が出た

意外だったのは、Yocto RTで、負荷をかけないほうが大きな遅れが出たことです。
起床遅れの最大は、負荷ありの42〜54µsに対し、負荷なしでは2,105〜5,925µsでした。

優先度80の`cyclictest`は、本来なら、タイマの時刻に優先度なしのタスクを押しのけてすぐ動きます。
ところがトレースでは、`cyclictest`が起こされて動ける状態なのに、優先度なしの`systemd`が動き続けていました（[図3-6](#fig-3-6)の上）。

疑わしいのは、カーネルのfair serverという仕組みです。
fair serverは、優先度ありのタスクがCPUを使い続けても、優先度なしのタスクが動ける時間をCPUごとに取っておきます（Yoctoのカーネル6.18では、1CPUあたり1秒のうち50ms）。
全CPUでこの時間を0にすると、外れ値は消え、最大は30〜33µsになりました（[図3-6](#fig-3-6)の下）。
fair serverが取っておいた時間で`systemd`が動き、`cyclictest`を待たせたと考えると、観察と合います。
ただし、この仕組みは推定で、カーネルの設計と合わない部分も残っています。

![既定の設定では、cyclictestが起こされた後も、優先度なしのsystemdがfair serverの取っておいた時間で動き続け、cyclictestはsystemdが終わるまで待つ。fair serverを0にすると、cyclictestはタイマの時刻にsystemdを押しのけてすぐ動く](/img/robotics/ros/ros2-yocto-rt-diagram-fair-server.png)
*<a id="fig-3-6"></a>図3-6　Yocto RTで、負荷なしのときにsystemdがcyclictestを待たせるイメージ（トレースの観察を1つのCPUの上に描いたもの、長さは実測ではない）*

:::info
fair serverを0にすると、優先度ありのタスクがCPUを使い切ったときに、優先度なしのタスクが動けなくなるおそれがあります。
このカーネルの設定（`CONFIG_RT_GROUP_SCHED`なし）では、以前のRTスロットリング（`sched_rt_runtime_us`）は働かず、fair serverがその代わりをしています。
使う前に、優先度ありのタスクがCPUを使い続けない作りになっているかを確かめる必要があります。
:::

### 3.6 mlockallが最初の応答を約1ms遅らせていた

Yocto RTのROS 2経由の応答は、負荷のあり・なし、隔離のあり・なしによらず、どの回も最初の1件だけが1.1〜2.1msでした。
2件目からは1ms未満です。

トレースから考えた原因は、遅れを減らすために使った`mlockall`です。
`mlockall`は、プロセスのメモリを物理メモリに固定し、実行中にページの割り当てで止まらないようにする関数です。
`MCL_FUTURE`を付けて呼ぶと、後からプロセスが使えるようにしたメモリの領域も、その時点で物理メモリを割り当てます。
ファイルに結び付かない作業用の領域（ヒープなど）は、割り当てるときにゼロで埋めます。

C言語の標準ライブラリのglibcは、`malloc`でメモリを切り出す元になる領域を持っていて、これをアリーナと呼びます。
アリーナは、スレッドが増えて必要になったときに、新しく作られます。
ROS 2の`publish()`の中でも、ROS 2のライブラリやDDSが`malloc`でメモリを確保することがあり、この仕組みの影響を受けます。
トレースでは、最初の`publish()`の中でアリーナが新しく作られ、`mlockall`のために、その2MiBをまとめてゼロで埋めていました。
この処理に約1.0msかかっていました（[図3-7](#fig-3-7)の上）。
2件目からは作ったアリーナを使い回すので、この処理は起きません。

環境変数`MALLOC_ARENA_MAX=1`でアリーナを1つに制限すると、起動時からあるアリーナを使い、新しく作りません。
最初の1件は、負荷のあり・なしとも207〜299µsになりました（[図3-7](#fig-3-7)の下）。
ただし、すべてのスレッドが1つのアリーナを取り合うので、`malloc`の待ちが増えるおそれがあります。

![既定の設定では、1件目の応答だけが、publish()の中で新しいアリーナを作り2MiBをゼロで埋める約1.0msの処理を含み、1.1〜2.1msになる。2件目からはこの処理が無い。MALLOC_ARENA_MAX=1では1件目もこの処理が無く、207〜299µsになる](/img/robotics/ros/ros2-yocto-rt-diagram-arena.png)
*<a id="fig-3-7"></a>図3-7　ROS 2経由の応答で、最初の1件だけが遅くなるイメージ（長さは実測ではない）*

実行中に止まらないように使った`mlockall`が、新しいアリーナを作る最初の1回には、物理メモリの割り当てをまとめて行う分の遅れを足していたことになります。

## 4. まとめ

はじめの問いへの答えです。
ROCK 5CのUbuntu Serverでは、負荷をかけると、優先度を付けてもROS 2タイマの周期のずれの最大が2ms台になる回がありました。
1msを下回るという判定の基準は満たしません。
Yoctoで組むと、標準のカーネルでも最大は149〜162µsで、基準を満たしました。

ただし、本記事でおことわりしておきたいことがあります。
実際の構成は、本記事の基準ではなく、作るシステムの要件から選びます。
たとえば「アームを決めた軌道どおりに動かしたい」という要求があれば、まずその要求を分析し、制御周期、周期のずれの許容値、同じボードで動かすほかの処理といった、測って確かめられる（検証可能性のある）要件として定義します。
構成を選ぶのは、その後です。
許容値が決まっていれば、[表4-1](#tbl-4-1)から構成の候補を選べます。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-4-1"></a>表4-1　ROS 2タイマのずれの許容値ごとに選べる構成（優先度を付け、本記事の負荷をかけた場合）</em>

| ずれの許容値（目安） | 選べる構成 | 本記事で観測した最大 |
|---|---|---|
| 数ms | Ubuntu | 2.1〜2.3ms |
| 数百µs（1ms未満） | Yocto標準 | 149〜162µs |
| 100µs前後 | Yocto RT | 99.3〜110µs |

ただし、遅れを縮める手段には、それぞれ引き換えになるものがあります。
作る手間や保守も要件に入るので、両方を見て選びます（[表4-2](#tbl-4-2)）。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-4-2"></a>表4-2　遅れを縮める手段と、引き換えになるもの（ROCK 5Cの場合）</em>

| 手段 | 得られるもの | 引き換えになるもの・限界 |
|---|---|---|
| <span style="white-space: nowrap">Yoctoに替える</span> | Ubuntuに比べて、ずれの最大が1ms未満（149〜162µs）。<br>PREEMPT_RTに切り替えられる。<br>カーネルを更新し続けられる（ubuntu-rockchipは2024-09の版が最後） | aptでROS 2を入れる手軽さ。<br>初回のビルドに数時間。<br>カーネルを自分でビルドして更新する |
| <span style="white-space: nowrap">Yocto RTに替える</span> | Yocto標準に比べて、カーネルの起床遅れが42〜54µs<br>（Yocto標準は273〜622µs）。<br>ROS 2タイマのずれの最大が約50µs小さい | ROS 2の通信の遅れは、範囲が重なる |
| <span style="white-space: nowrap">CPUを隔離する</span> | CPU6・7の起床遅れが5µs。<br>ROS 2経由の応答が約250µs | 隔離した2つのCPUを、ほかの処理に使えない。<br>ROS 2タイマのずれは下がらなかった（3.4の構成） |
| <span style="white-space: nowrap">fair serverを0にする</span> | 負荷なしの外れ値が消える（30〜33µs） | 優先度なしのタスクが動けなくなるおそれ |
| <span style="white-space: nowrap">`mlockall`</span> | メモリを固定し、実行中にページの割り当てで止まらない | 新しいアリーナを作る最初の1回に、約1msの遅れ |
| <span style="white-space: nowrap">`MALLOC_ARENA_MAX=1`</span> | 最初の1件が207〜299µs | 全スレッドが1つのアリーナを取り合い、`malloc`の待ちが増えるおそれ |

本記事の値は、ROCK 5C 1台に`stress-ng`の1種類の負荷をかけて、5分ずつ測った観測値です。
運転時間を延ばしたり負荷を変えたりすれば、さらに大きい値が出ることがあります。
また、UbuntuとYoctoはカーネルやツールの版も違うので、差のすべてがプリエンプションの方式によるものではありません。
自分のシステムの許容値と比べるときは、そのシステムの負荷で測り直してください。

第二弾以降では、ROCK 5C向けのYoctoにROS 2 JazzyとPREEMPT_RTのカーネルを載せる手順と、測定の方法の詳細をまとめる予定です。

