---
title: ROS 2の1ms周期の制御は、ROCK 5CのUbuntuで回せるか ― UbuntuとYoctoで測った
author: maruyama-tomotaka
date: 2026-12-18
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags: [ROS2, Yocto, リアルタイム, ubuntu, 環境構築, advent2026]
---

<style>
.post__content h5 {
  font-size: 1.15rem;
  font-weight: 600;
  margin-top: 1.5rem;
  margin-bottom: 0.5rem;
}
</style>

本記事は[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/)第18日目の記事です。

初投稿です。

&nbsp;

## TL;DR

&nbsp;

- ROCK 5C向けのコミュニティ版のUbuntuは、カーネルが6.1で、プリエンプションの方式はPREEMPT_VOLUNTARYです。`stress-ng`の負荷をかけると、優先度を付けても、ROS 2タイマのずれの最大は2回とも2ms台になりました。別の起動で測った2回を含めると、4回のうち3回が2ms台です。1ms周期の制御に向いているとは言えません
- 優先度を付けたYoctoは、カーネルが6.18でPREEMPTの標準が約150µs、PREEMPT_RTのYocto RTが約100µsでした
- 値はROCK 5C 1台の観測値で保証値ではありません。Ubuntuの判定は、負荷の中身で変わりえます
- **用途や要件に合わせてOSを選ぶ必要がありますが、どのOSでも、優先度の付与などリアルタイム性にかかわる設定の調整が欠かせません**

根拠は、「はじめに」の「[1.2.2 結果の概要](#result-summary)」と、検証編の「[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)」にまとめています。

&nbsp;

## 1. はじめに

&nbsp;

### 1.1 対象読者と記事の構成

&nbsp;

本記事は、Linuxが動くボードでROS 2を使う構成を検討している、次のような人を想定しています。

- **UbuntuでROS 2を使っている人**：
  制御周期のずれが気になり、Ubuntuのままでよいかを知りたい
- **Yoctoでイメージを作っている人**：
  ROS 2をYoctoに載せる手順と、PREEMPT_RTで遅れがどう変わるかを知りたい
- **OSの構成を決める人**：
  Ubuntuで済ませるか、YoctoやPREEMPT_RTで組むかを判断する材料が欲しい

読み手に求める前提知識は、読む部分で違います。

| 読む部分 | 求める前提知識 |
|---|---|
| <span style="white-space: nowrap">共通</span> | Linuxのコマンド操作、ROS 2の基本（ノード、トピック、`ros2 run`） |
| <span style="white-space: nowrap">準備編のYoctoの手順</span> | WSL2でコマンドを打てること。<br>Yoctoの経験は前提にせず、用語は準備編の「[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)」の中の用語の折りたたみで説明します |
| <span style="white-space: nowrap">検証編</span> | スケジューリングの優先度とプリエンプションは、検証編の「[3.1.2 プリエンプションの方式と優先度が要る理由](#preemption)」で説明します |

選定の判断だけが目的の場合は、TL;DR、「はじめに」の「[1.2.2 結果の概要](#result-summary)」、「[3.6 まとめと注意点](#36-まとめと注意点)」は、この前提知識なしで読めます。

記事は2部に分かれています。

- **準備編**：
  3つのOSを、同じ測定ができる状態にするまでの準備です。
  Yoctoはイメージを作る手順を載せます。
  Ubuntuは、コマンドの手順ではなく、設定した内容を載せます
- **検証編**：
  測定の条件と方法、3つのOSの比較、Yocto RTのチューニング、考察、OSの選び方、まとめと注意点です

用語の説明は2か所にあります。

- **記事全体で使う言葉**：
  「はじめに」の「[1.3 検証の前提](#13-検証の前提)」の中の「[1.3.4 本記事で使う言葉](#terms)」
- **Yoctoの用語**：
  準備編の「[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)」の中の用語の折りたたみ

図と表の番号は、大見出しの番号ごとに付けています。
例えば[図3-2](#fig-3-2)は検証編の2つ目の図、[表A-1](#tbl-a-1)は付録Aの1つ目の表です。

読む時間の目安は次のとおりです。
1分あたり500字で見積もり、コードと折りたたみの中は数えていません。

| 読む範囲 | 目安 |
|---|---|
| <span style="white-space: nowrap">TL;DR</span> | 約1分 |
| <span style="white-space: nowrap">1. はじめに</span> | 約13分 |
| <span style="white-space: nowrap">2. 準備編</span> | 約26分<br>手順を実行する時間は別 |
| <span style="white-space: nowrap">3. 検証編</span> | 約51分 |
| <span style="white-space: nowrap">付録</span> | 必要な所だけを参照する |
| <span style="white-space: nowrap">選定の判断だけ</span> | 約10分<br>TL;DR、「[1.2 この記事の問いと結果の概要](#12-この記事の問いと結果の概要)」、「[3.6 まとめと注意点](#36-まとめと注意点)」 |

読み手ごとの入口は、次のとおりです。

- **Ubuntuのままで足りるかを知りたい人**：
  [検証編](#3-検証編)の「[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)」と「[3.5 OSの選び方](#35-osの選び方)」へ
- **Yoctoでイメージを作りたい人**：
  [準備編](#2-準備編)の「[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)」へ
- **測定の妥当性を確かめたい人**：
  「[3.1 測定の条件と方法](#31-測定の条件と方法)」と、「[3.6.2 結果の前提と測っていないこと](#limitations)」へ
- **別のボードや用途への転用を検討している人**：
  数値はROCK 5Cとこの負荷での観測値で、そのままは使えません。
  持ち帰れる範囲は、「[3.6.2 結果の前提と測っていないこと](#limitations)」の冒頭にあります

&nbsp;

### 1.2 この記事の問いと結果の概要

&nbsp;

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [1.2.1 制御の要件とこの記事の問い](#s1-2-1) | 記事の問いと、答える範囲 |
| [1.2.2 結果の概要](#result-summary) | 判定の基準、ROS 2タイマのずれの表と図、結果の要点 |

&nbsp;

#### <a id="s1-2-1"></a>1.2.1 制御の要件とこの記事の問い

&nbsp;

組込みの制御系では、設計の早い段階で、プロセッサ（マイコンか、Linuxが動くSoCか）を決めることが多いです。
それと合わせて、OSを載せるか（LinuxやリアルタイムOS）、OSを使わずにベアメタルで作るかを決めることも多いです。
制御ループだけをマイコンやFPGAに任せる構成もあります。

判断の材料はいくつもありますが、本記事で扱うのは、処理の遅れの最悪値（最悪レイテンシ）です。
制御周期に対して、遅れがmsのオーダーまで許されるのか、それともµsのオーダーに抑える必要があるのか。
これを要件定義（もしくは基本設計）の時点で決めることが、私の経験では多いです。

ROS 2を使うならOSが前提になり、多くの場合Ubuntu Serverを選びます。
ROS 2 Jazzyをaptで入れられる（Tier 1の）OSは、Ubuntu 24.04だけです。
Tier 1は、ROS 2の開発チームがテストを頻繁に回し、パッケージを配布する対象の環境です（[REP 2000](https://www.ros.org/reps/rep-2000.html)）。

そこで、Ubuntu Serverの上で、ROS 2で1ms周期の制御を回せるのか、という疑問が浮かびました。
もう少し具体的に言い換えると「ROS 2のノードを1ms周期で動かしたとき、遅れの最大はどの程度のオーダーになるのか」です。

この問いには、次の範囲で答えます。

- **測ったUbuntu**：
  ROCK 5C向けに公式のUbuntu Serverは無く、本記事で測るのはコミュニティ版のイメージです。
  公式イメージやほかのボードのUbuntuに、そのまま当てはまる話ではありません
- **観測した最大**：
  測定で分かるのは、測定した時間の中で出た最大値までです。
  本記事ではこれを「観測した最大」と呼びます。
  遅れがそれを超えないことを保証する上限（最悪値）ではなく、運転時間を延ばせば、さらに大きい値が出る可能性があります
- **OSを使わない構成**：
  本記事は、OSを載せると決めた後の話で、OSレスの構成とは比べていません。
  ESP32やSTM32のようなマイコン向けのROS 2として「[micro-ROS](https://micro.ros.org/)」もありますが、本記事では扱いません

&nbsp;

#### <a id="result-summary"></a>1.2.2 結果の概要

&nbsp;

「このボードのUbuntu Serverで、ROS 2の1ms周期の制御を回せるのだろうか？」

この負荷では、このボードのUbuntuでは、ROS 2の1ms周期の制御は難しいという結果でした。
判定の基準と、基準に含まないものは次のとおりです。

- **「向いている」の基準**：
  優先度を付けたときに、タイマのずれの最大が周期の1msを下回ること。
  ずれの最大が1ms未満であることは、隣り合う2回のコールバックの間隔が2msを超えた周期が無いことと同じです
- **基準に含まないもの**：
  1ms周期の制御では、周期ごとにタイマで起き、入力、演算、出力を済ませて、次の周期まで待ちます。
  1msの枠は、起きるまでのずれと、入力から出力までの時間で分け合います。
  本記事の基準は前者だけを見るもので、測定のノードはコールバックでGPIOの操作と時刻の記録しか行いません。
  後者には、ROS 2ならノード間の通信も入ります。
  本記事の測定では、外部入力を受けたノードから別のノードへメッセージで渡し、出力するまでに、定常で平均約200µsかかりました

![1ms周期の制御では、周期ごとに起きるまでのずれと、入力から出力までの処理が1msの枠を分け合う。本記事の測定のノードは、コールバックで時刻を記録し、隣り合う2回の間隔と1msとの差をずれとして測る](/img/robotics/ros/ros2-yocto-rt-period-timeline.png)
*<a id="fig-1-1"></a>図1-1　1ms周期の制御の流れと、本記事のタイマのずれが測る範囲（模式図。値は実測ではない）。上は想定する制御、下は本記事の測定のノード。ずれは隣り合う2回のコールバックの間隔と1msとの差で、理想の時刻に対する遅れではない*

負荷をかけたときの、ROS 2タイマの周期のずれの最大は次のとおりです。
「優先度あり」「優先度なし」の意味は「[1.3.4 本記事で使う言葉](#terms)」に、負荷と条件は「[3.1.6 実行時の調整](#runtime-tuning)」にあります。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-1-1"></a>表1-1　負荷ありのROS 2タイマの周期のずれの最大</em>

| 負荷ありでの周期のずれの最大（各回の最大の範囲。最初の周期を除く） | 優先度なし | 優先度あり |
|---|---|---|
| Ubuntu（コミュニティ版） | 18.6〜19.4ms | 2.1〜2.3ms |
| Yocto標準 | 6.5〜13.4ms | 149〜162µs |
| Yocto RT | 14.3〜14.6ms | 99.3〜110µs |

![負荷ありでは、優先度を付けたYoctoの2つだけが、ROS 2タイマの周期のずれの最大を制御周期の1msより小さくした](/img/robotics/ros/ros2-yocto-rt-timer-jitter-max.png)
*<a id="fig-1-2"></a>図1-2　ROS 2タイマの周期のずれの最大（負荷あり、最初の周期を除く）。横軸は対数目盛で、縦の太い線が制御周期の1ms。点は回ごとの最大、横の線はその範囲*

結果の要点は次のとおりです。

- 優先度を付けないと、どのOSもms単位でした
- 優先度を付けると、ずれの最大が1msを下回ったのはYoctoの2つだけで、Ubuntuは2ms台の回がありました
- Ubuntuの判定は負荷の中身で変わりえます。
  詳しくは「[3.2.5 Ubuntuの最大とmadvise](#ubuntu-madvise)」にあります
- Yoctoでも、負荷がないときに、カーネルの起床遅れでms単位の外れ値が出ました。
  詳しくは「[3.2.4 負荷なしの結果](#s3-2-4)」にあります

測定の詳しい結果は「[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)」に、結果の前提と測っていないことは「[3.6.2 結果の前提と測っていないこと](#limitations)」にあります。

&nbsp;

### 1.3 検証の前提

&nbsp;

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [1.3.1 使ったボードと比べた3つのOS](#s1-3-1) | 購入したボードと、比べる相手をYoctoで作った理由 |
| [1.3.2 検証した環境](#s1-3-2) | ボード、OS、カーネル、ROS 2、測定ツールの版 |
| [1.3.3 測った4つの指標](#four-metrics) | 4つの指標と、測定の進め方の概要 |
| [1.3.4 本記事で使う言葉](#terms) | 記事全体で使う言葉の定義 |
| [1.3.5 検証の前の注意](#s1-3-5) | 無線の扱い、検証結果の扱い、生成AIの使い方 |

&nbsp;

#### <a id="s1-3-1"></a>1.3.1 使ったボードと比べた3つのOS

&nbsp;

確かめるために、AliExpressの独身の日セールで[Radxa ROCK 5C](https://docs.radxa.com/en/rock5/rock5c)（RK3588S）を購入しました。

![購入したRadxa ROCK 5C](/img/robotics/ros/ros2-yocto-rt-rock5c-board.jpg)
*<a id="fig-1-3"></a>図1-3　購入したRadxa ROCK 5C（4GB版）*

ところが詳しく調べてみると、RadxaがROCK 5C向けに[公式に配布しているOS](https://docs.radxa.com/en/rock5/rock5c/download)はDebianとAndroidで、Ubuntuはありませんでした。（困ったなぁ…）
使えるのは、コミュニティの[ubuntu-rockchip](https://github.com/Joshua-Riek/ubuntu-rockchip)のイメージのみです。
ただし、PREEMPT_RTのカーネルを入れる公式の手段がなく、プロジェクトも2026-04-29にアーカイブされていました。

上記のような課題があるため、比べる相手として、[Yocto](https://www.yoctoproject.org/)で同じソースから標準カーネルとPREEMPT_RTカーネルのイメージを組みました。
比べたOSは、Ubuntu、Yocto標準、Yocto RTの3つです。
違いは、この後の「[1.3.4 本記事で使う言葉](#terms)」で説明します。

&nbsp;

#### <a id="s1-3-2"></a>1.3.2 検証した環境

&nbsp;

検証の環境は次のとおりです。

- **ボード**：
  Radxa ROCK 5C
  - **SoC**：RK3588S
  - **CPU**：Cortex-A76 ×4、Cortex-A55 ×4
  - **メモリ**：4GB
- **Ubuntu**：
  - **イメージ**：ubuntu-rockchip v2.4.0のUbuntu 24.04 server
  - **カーネル**：`6.1.0-1025-rockchip`
- **Yocto**：
  - **版**：Wrynose（6.0.4）
  - **カーネル**：`linux-yocto` 6.18.52
- **ROS 2**：
  Jazzy
- **測定ツール**：
  - **Yocto**：`rt-tests` 2.10、`stress-ng` 0.20.01
  - **Ubuntu**：`rt-tests` 2.5、`stress-ng` 0.17.06

&nbsp;

#### <a id="four-metrics"></a>1.3.3 測った4つの指標

&nbsp;

測ったのは次の4つです。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-1-2"></a>表1-2　測った4つの指標</em>

| 指標 | 何を測るか | 測り方 |
|---|---|---|
| カーネルの起床遅れ | タイマで起こしたスレッドが、実際に動き出すまでの遅れ | [`cyclictest`](https://git.kernel.org/pub/scm/utils/rt-tests/rt-tests.git/)（rt-tests） |
| ROS 2タイマの周期のずれ | 1ms周期のタイマのコールバックが、規定の周期からずれた量 | ノードがコールバックの時刻をボード上で記録 |
| ROS 2メッセージの遅れ | 別のプロセスへDDS経由で送ったメッセージが届くまでの遅れ | [`performance_test`](https://gitlab.com/ApexAI/performance_test) |
| 外部入力への応答 | 外から入れたパルスに、ボードが別のGPIOで応答するまでの遅れ | Arduino互換機からGPIOにパルスを入れる |

ROS 2メッセージの遅れを測る`performance_test`はリポジトリの名前で、Yoctoのレシピ名は`performance-test`、Ubuntuのパッケージ名は`ros-jazzy-performance-test`、実行ファイルは`perf_test`です。

測定の進め方は次のとおりです。

| 観点 | 進め方 |
|---|---|
| <span style="white-space: nowrap">負荷</span> | [`stress-ng`](https://github.com/ColinIanKing/stress-ng)でCPU、メモリ、I/Oに負荷をかける条件と、かけない条件を測りました |
| <span style="white-space: nowrap">周波数</span> | どちらの条件でも、CPUの周波数を固定しました |
| <span style="white-space: nowrap">時間と回数</span> | 1回5分の測定を、条件ごとに2〜3回行いました |
| <span style="white-space: nowrap">外からの確認</span> | 外部入力への応答の一部は、オシロスコープで外から確かめました |

詳しくは検証編の「[3.1 測定の条件と方法](#31-測定の条件と方法)」で説明します。

&nbsp;

#### <a id="terms"></a>1.3.4 本記事で使う言葉

&nbsp;

本記事では、次の言葉を使います。

- **Ubuntu**：
  ubuntu-rockchipのUbuntu 24.04 server。カーネルはRockchip BSPの6.1（PREEMPT_VOLUNTARY）をそのまま使う。
  BSPは、SoCのメーカーがボード向けに配るカーネルやドライバの一式
- **Yocto標準**：
  Yoctoで組んだイメージに、`linux-yocto` 6.18をプリエンプションの既定の設定（PREEMPT）で載せたOS
- **Yocto RT**：
  Yocto標準と同じイメージで、カーネルの設定フラグメントを1つ追加してPREEMPT_RTにしたOS
- **設定フラグメント**：
  Yoctoのカーネルの用語でkernel configuration fragment。カーネルの設定（`.config`）に、指定した行だけを重ねて変える小さなファイル（`.cfg`）。
  [Yocto 5.2以降](https://docs.yoctoproject.org/migration-guides/release-notes-5.2.html)の`OE_FRAGMENTS`（`conf/fragments/`）も「Configuration Fragments」と呼ばれるが、別の機能
- **優先度あり**：
  測定するプログラムを、リアルタイム用のスケジューリング（SCHED_FIFO、優先度80）で動かした状態。通常のプロセスより先にCPUを使える。
  あわせて`mlockall`でメモリをRAMに固定し、ページの読み込みによる遅れを減らす。
  ただし、ROS 2メッセージの遅れを測る`perf_test`には`mlockall`を渡していない
- **優先度なし**：
  測定するプログラムを、Linuxの既定のスケジューリング（SCHED_OTHER）のまま動かした状態
- **負荷あり**：
  測定中に`stress-ng`でCPU、メモリ、I/Oに負荷をかけた状態
- **CPUの隔離**：
  起動引数（`isolcpus`、`irqaffinity`）で、CPU6・7にスケジューラの負荷分散と既定の割り込みが来ないようにし、測定するプログラムをそこに置くこと
- **観測した最大**：
  測定の1回ごとの最大値。表に出す範囲は、回ごとの最大の最小〜最大
- **プリエンプションの方式**：
  カーネルの処理を途中で中断して、優先度の高いタスクに切り替えられる範囲の設定。
  本記事ではPREEMPT_VOLUNTARY（Ubuntu）、PREEMPT（Yocto標準）、PREEMPT_RT（Yocto RT）の3つが出てくる。
  違いは検証編の「[3.1.2 プリエンプションの方式と優先度が要る理由](#preemption)」で説明する
- **DDS**：
  ROS 2がノードの間でメッセージを送るのに使う通信の仕組み（Data Distribution Service）。
  ROS 2のプロセスの中では、DDSの処理のスレッドも動く

&nbsp;

#### <a id="s1-3-5"></a>1.3.5 検証の前の注意

&nbsp;

検証の前に、無線の扱い、検証結果の扱い、生成AIの使い方について書いておきます。

##### <a id="s1-3-5-1"></a>1.3.5.1 無線を使えない状態にして検証した

&nbsp;

:::alert
ROCK 5Cには、Wi-FiとBluetoothの無線モジュール（AIC8800、USB接続）が載っています。
本記事で使ったボードはAliExpressで購入した海外からの輸入品で、技適（技術基準適合証明）のマークがありませんでした。
日本国内で技適マークの無い無線機器から電波を出すと、電波法に違反するおそれがあります。
:::

そのため、無線を使えない状態にしてから検証しました。

| 対象 | 無線を使えなくした方法 |
|---|---|
| <span style="white-space: nowrap">Yoctoのイメージ</span> | カーネルからWi-FiとBluetoothのドライバを外しました（`CONFIG_WLAN`、`CONFIG_BT`） |
| <span style="white-space: nowrap">Ubuntuのイメージ</span> | ubuntu-rockchipのイメージにはAIC8800のドライバが入っていて、そのまま起動すると読み込まれます。<br>最初に起動する前にイメージを編集して、ドライバを読み込まないようにしました |
| <span style="white-space: nowrap">測定の前</span> | 無線モジュールのUSBの`authorized`に0を書いて、カーネルから使えないようにしました（ボードからは外していません） |

日本国内で販売されていない海外からの輸入品を使う場合は、技適マークの有無を確かめるか、無線を使えない状態にしてから起動する必要があります。
手順は、準備編の「[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)」のカーネルの設定と、「[2.3 Ubuntuを測定できる状態にする](#23-ubuntuを測定できる状態にする)」のイメージの編集で説明します。

##### <a id="s1-3-5-2"></a>1.3.5.2 検証結果は保証値ではない

&nbsp;

:::info
- 本記事の値は、ROCK 5C 1台で、1回5分の測定を2〜3回行った観測値です。
- 値は、負荷の種類や設定で大きく変わります。
  - たとえばUbuntu・優先度ありのカーネルの起床遅れの最大は、負荷に使った`stress-ng`のmadviseを止めるだけで、約9〜10msから842〜895µsに下がりました。
:::

##### <a id="s1-3-5-3"></a>1.3.5.3 検証にはClaudeを使った

&nbsp;

測定は、条件のパターン数が多く、3つのOSの比較だけで約16時間かかりました。
内訳は、Yocto標準が約8.1時間、Yocto RTが約4.3時間、Ubuntuが約3.6時間です。
追加の測定も含めると、約26時間でした。（めちゃくちゃ時間かかった…）
平日の日中や夜間も続けて回すため、検証の実行、記録、集計には、生成AIのClaude（Anthropic）を使いました。
分担は次のとおりです。

- **筆者**：
  ボードと測定機材の準備と配線、測定条件の決定、結果の確認、記事の執筆・編集
- **Claude**：
  測定スクリプトの作成と実行、記録の整理、集計、記事を書き下すための材料集め

記事の数値は、測定で残った元のデータと照合して確かめています。

&nbsp;

## 2. 準備編

&nbsp;

準備編では、3つのOSを、同じ測定ができる状態にするまでの準備を説明します。
測定の結果は、[検証編](#3-検証編)にまとめています。
次の順に進みます。

1. [2.1 3つのOSの構成](#21-3つのosの構成)：3つのOSで何が同じで、何が違うか
2. [2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)：ビルドからmicroSDへの書き込み、初回起動まで
3. [2.3 Ubuntuを測定できる状態にする](#23-ubuntuを測定できる状態にする)：イメージの編集と、ソフトウェアの追加

準備に使ったものと、かかった時間は次のとおりです。
表は、Yoctoの準備、Ubuntuの準備（比べる場合）、検証編の外部入力への応答を測る場合の順に並べています。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-1"></a>表2-1　準備に使ったもの</em>

| もの | 使ったもの・条件 |
|---|---|
| **Yoctoの準備** | |
| ビルドするPC | WindowsのPCのWSL2で動かしたUbuntu 24.04。16スレッド、メモリ64GB |
| ビルドに使うディスク | 約52GBを使う（標準とRTを1回ずつビルドした時点） |
| ネットワーク（ビルドするPC） | 初回のビルドでソースを約11GB取得する |
| ボード | Radxa ROCK 5C（4GB版） |
| microSD | イメージを書き込んで、ボードを起動する。SanDisk Extreme 64GB（microSDXC、UHS-I、`SDSQXAH-064G-GN6MN`） |
| 電源 | USB Type-Cの電源アダプタ。5V 3A |
| Ethernet | ボードとPCを直結するLANケーブル。PC側はUSB-Ethernetアダプタを使った |
| シリアル（任意） | 3.3VのUSB-UART変換アダプタ（1,500,000bpsに対応したもの）。起動しないときに原因を見る |
| 冷却 | ボードのヒートシンク（ファンは付けていない）。ヒートシンクだけでも全力の負荷ではサーマルスロットリング（温度による周波数の引き下げ）が起きたので、測定ではCPUの周波数を固定した。<br>値は「[3.1.6.2 周波数の固定とサーマルスロットリング](#s3-1-6-2)」 |
| **Ubuntuの準備（比べる場合）** | |
| ホスト側（Ubuntuのイメージの編集と.debの収集） | WindowsのPC。WSL2のUbuntu 24.04で、イメージのloopマウントと、arm64の.debの収集を行う |
| Ubuntuのイメージ | 元の`.img.xz`が約1.1GB、展開した`.img`と編集済みの`.img`が各約4.8GB。集めた.debは147MB |
| microSD（Ubuntu用） | 編集済みの`.img`（4,820,303,872バイト）を書き込める容量。書き込みはYoctoと同じbalenaEtcher |
| Ubuntuの準備のネットワーク | ボードはインターネットにつながない。PCで集めた.debと`libgpiod-2.3.2.tar.xz`を`scp`で送る |
| **外部入力への応答を測る場合** | |
| パルス源と配線 | Arduino Uno互換機、ブレッドボード、分圧の抵抗（5kΩと10kΩ）、ジャンパ線。<br>つなぎ方は「[3.1.4 ハードウェアと配線](#s3-1-4)」 |
| オシロスコープ（任意） | 外部入力への応答の較正にだけ使った（Rigol DHO804） |

ビルドにかかった時間は、付録Aの[表A-1](#tbl-a-1)にあります。

&nbsp;

### 2.1 3つのOSの構成

&nbsp;

比べた3つのOSの構成を、3つの層に分けて示します。

![3つのOSは下の層のカーネルだけが違い、ROS 2と測定ノードの層と実行時のチューニングの層は共通](/img/robotics/ros/ros2-yocto-rt-diagram-os-layers.png)
*<a id="fig-2-1"></a>図2-1　3つのOSの構成の3つの層*

| 区分 | 中身 |
|---|---|
| <span style="white-space: nowrap">イメージに入るもの</span> | 1.のカーネルと、2.のROS 2と測定ノード |
| <span style="white-space: nowrap">イメージに入れないもの</span> | 3.の実行時のチューニング。測定のたびに自作スクリプトが設定する。<br>説明は「[3.1.6 実行時の調整](#runtime-tuning)」 |
| <span style="white-space: nowrap">Ubuntu</span> | カーネルを替えずに使った。<br>手順は「[2.3 Ubuntuを測定できる状態にする](#23-ubuntuを測定できる状態にする)」 |

&nbsp;

#### <a id="s2-1-1"></a>2.1.1 Yocto標準とYocto RTの違いは設定フラグメント1つ

&nbsp;

Yocto標準とYocto RTの差分は、カーネルに`CONFIG_PREEMPT_RT=y`を追加する設定フラグメント（`preempt-rt.cfg`）1つだけです。
どちらも、同じレイヤーの同じコミットからビルドしました。
RT用のカーネルレシピ`linux-yocto-rt`は使わず、どちらもOE-core（Wrynose）の`linux-yocto`レシピでビルドしました。
カーネル6.12以降はmainlineで設定だけでPREEMPT_RTを有効にできるので、標準とRTでソースとコミットをそろえるためです。
ソースは[linux-yocto](https://git.yoctoproject.org/linux-yocto/)の6.18.52で、コミットは`364c4b44ab`です。

カーネルの設定は、次のように組み立てます。

![共通の設定から標準とRTの.configを作り、RTのときだけkas/preempt-rt.ymlがpreempt-rt.cfgを追加する](/img/robotics/ros/ros2-yocto-rt-diagram-kernel-config.png)
*<a id="fig-2-2"></a>図2-2　標準とRTのカーネルの設定の組み立て*

設定フラグメントを追加する仕組みは、この後の「[2.2.3 標準とRTのカーネルの設定](#kernel-config)」で説明します。

標準とRTを比べたときの差は、プリエンプションの方式だけの差ではありません。

- **差の中身**：
  PREEMPT_RTを有効にしたことに伴う、設定一式の違い。
  `.config`の差は34行あり、`CONFIG_PREEMPT_RT=y`以外は、PREEMPT_RTを有効にしたことでKconfigが自動で決めた設定。
  差の全文は「[A.1 Yoctoのパラメータ](#a-1)」にある
- **メモリの設定の例**：
  Transparent Huge Pages（THP、大きなページをカーネルが自動で使う仕組み）は、Yocto標準では有効（`CONFIG_TRANSPARENT_HUGEPAGE_ALWAYS=y`）で、Yocto RTでは無効
- **差に入っているもの**：
  負荷の`stress-ng --vm`はメモリを使うので、標準とRTの差には、プリエンプションの方式の違いとメモリの設定の違いが、分けられないまま入っている

&nbsp;

### 2.2 Yoctoのイメージを作る

&nbsp;

Yocto標準とYocto RTのイメージは、同じ`kas`の設定ファイルから、`kas build`を2回実行して作ります。

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [2.2.1 ビルドの手順](#s2-2-1) | WSL2の準備から`kas build`までの4つの手順 |
| [2.2.2 kasの設定ファイルと自作レイヤー](#s2-2-2) | ymlで固定したリポジトリと、自作レイヤーの中身 |
| [2.2.3 標準とRTのカーネルの設定](#kernel-config) | 設定フラグメントを追加する仕組みと、外した機能 |
| [2.2.4 イメージの区画と起動の設定](#image-layout) | `.wic`の区画、`extlinux.conf`、シリアル、固定アドレス |
| [2.2.5 microSDへの書き込みと初回起動の確認](#s2-2-5) | 書き込みの手順と、起動した後の確認項目 |

ビルドと起動でつまずいた点と対処は、付録Aの「[A.3 ビルドと起動でつまずいた点と対処](#a-3)」にまとめます。

<details>
<summary>Yoctoを使ったことが無い人向けの用語（クリックで開く）</summary>

この節で使う用語は次のとおりです。

- **Yocto Project**：
  組込みLinuxのイメージを、ソースからビルドして作るためのツールとメタデータの集まり。
  本記事では「Yocto」と書く。
  公式サイト：[https://www.yoctoproject.org/](https://www.yoctoproject.org/)
- **レイヤー**：
  レシピ（パッケージのビルド手順）と設定をまとめた単位。
  ボードへの対応やROS 2のパッケージを、レイヤーを重ねて追加する
- **BitBake**：
  レシピに従って、ソースの取得からビルド、イメージの作成までを実行するYoctoのビルドツール。
  コマンドは`bitbake`
- **kas**：
  設定ファイル（yml）に書いたレイヤーのリポジトリとコミットを取得するツール。
  取得した後、`local.conf`と`bblayers.conf`を作り、`bitbake`を実行する。
  公式サイト：[https://kas.readthedocs.io/](https://kas.readthedocs.io/)
- **sstate**：
  shared stateの略。
  タスクごとのビルド結果を保存しておき、入力が同じタスクでは保存した結果を再利用する仕組み
- **Wrynose**：
  本記事で使ったYoctoのリリースの名前（6.0系。本記事で使ったのは6.0.4）。
  Yoctoはリリースごとに名前が付く
- **machine、distro、image**：
  BitBakeに渡す3つの設定。
  machineはボード（本記事では`rock-5c`）、distroはOS全体の方針（init、パッケージの形式など）、imageはrootfsに入れるパッケージの組み合わせ
- **`local.conf`**：
  ビルドごとの設定ファイル。
  `kas`がymlから作る
- **bbappend**：
  別のレイヤーのレシピに、自分のレイヤーから変更を重ねるファイル（`<レシピ名>.bbappend`）
- **rootfs**：
  ボードの`/`になるファイルシステム
- **`.wic`**：
  Yoctoが作る、区画（パーティション）ごとmicroSDに書き込めるディスクイメージのファイル
- **U-Boot**：
  電源を入れた後に、カーネルを読み込んで起動するブートローダー
- **`extlinux`**：
  U-Bootが読む起動の設定ファイル（`extlinux.conf`）。
  起動するカーネルと起動引数を書く
- **`fitImage`**：
  カーネルとデバイスツリーを1つにまとめたファイル。
  U-Bootが読み込む

</details>

&nbsp;

#### <a id="s2-2-1"></a>2.2.1 ビルドの手順

&nbsp;

イメージは、次の4つの手順で作ります。
コマンドは、WSL2のUbuntu 24.04で打ちます。

1. WSL2にUbuntu 24.04を入れる（PowerShellで`wsl --install Ubuntu-24.04`）。
   インストール後にUbuntu 24.04を起動し、初回のユーザー作成を済ませる。
   ほかのディストリビューションが既定になっている場合は、`wsl -d Ubuntu-24.04`で開く。
2. ビルドホストのパッケージをaptで入れ、BitBakeが使うロケール（en_US.UTF-8）を作る。
3. `kas`を仮想環境に入れる。
4. kasのymlと自作レイヤーを、WSL2のLinux側のホームの下（私は`~/yocto/repo`）に置き、そのディレクトリで`kas build`を実行する。
   `~/yocto/repo`の下には、`kas/`（ymlの置き場所）と`meta-ros2-rt-bench/`（自作レイヤー）を置いた。

```shell
# 2. ビルドホストのパッケージ（付録Aの「ビルドホストのパッケージ」と同じ）
sudo apt-get update
sudo apt-get install -y gawk wget git diffstat unzip texinfo gcc build-essential chrpath socat cpio   python3 python3-pip python3-pexpect xz-utils debianutils iputils-ping python3-git python3-jinja2   python3-subunit zstd liblz4-tool file locales libacl1 python3-venv rsync lz4
sudo locale-gen en_US.UTF-8

# 3. kas
python3 -m venv ~/kas-venv
source ~/kas-venv/bin/activate
pip install kas==5.5

# 4. ビルドする場所の指定
#    KAS_WORK_DIRは、kasがレイヤーを取得し、ビルドする場所
mkdir -p ~/yocto/work
cd ~/yocto/repo
export KAS_WORK_DIR="$HOME/yocto/work"

# Yocto標準
kas build kas/rock5c-jazzy.yml

# Yocto RT（preempt-rt.ymlを重ねる）
kas build kas/rock5c-jazzy.yml:kas/preempt-rt.yml
```

標準とRTの違いは、2つ目のymlを`:`でつないで重ねるところだけです。
ビルドする対象は、ymlの`target: rt-bench-image`です（`bitbake rt-bench-image`と同じ）。

ビルドの流れは次の図のとおりです。

![kas/rock5c-jazzy.ymlだけでビルドすると標準のイメージ、kas/preempt-rt.ymlを重ねるとRTのイメージができる](/img/robotics/ros/ros2-yocto-rt-diagram-build-flow.png)
*<a id="fig-2-3"></a>図2-3　`kas`による標準とRTのビルドの流れ*

RTのymlは出力先（`TMPDIR`）だけを分け、`downloads`と`sstate-cache`は標準と共有します。
そのため、標準の後にRTをビルドすると、カーネルとイメージ以外はビルド結果を再利用できます。

&nbsp;

ビルドの環境と置き場所は次のとおりです。

| ビルドの環境 | 使ったもの・値 |
|---|---|
| <span style="white-space: nowrap">ビルドツール</span> | `kas`は5.5で、`pip`で仮想環境に入れた。<br>`bitbake`は2.18.0で、`kas`が取得する |
| <span style="white-space: nowrap">並列度</span> | 16。`BB_NUMBER_THREADS`などは指定せず、既定値のCPUのスレッド数のまま |
| <span style="white-space: nowrap">ディスクの内訳</span> | 標準とRTを1回ずつビルドした時点で、`downloads`が11GB、`sstate-cache`が7.1GB、`tmp`が20GB、`tmp-rt`が14GB。<br>合計は[表2-1](#tbl-2-1) |
| <span style="white-space: nowrap">置き場所</span> | `KAS_WORK_DIR`と`~/yocto/repo`は、WSL2のLinux側のファイルシステム（ext4の仮想ディスク）のホームの下に置いた。<br>WSL2の仮想ディスクは、既定ではCドライブに置かれ、ビルドで使うディスクはこの中に増える |

`kas`の公式文書は、インストールに`pipx`を勧めています（[kasのGetting Started](https://kas.readthedocs.io/en/5.5/userguide/getting-started.html)）。
私は`pip`で仮想環境に入れたので、Ubuntu 24.04で仮想環境を作るための`python3-venv`も入れています。

ビルドホストに要るパッケージの一覧は、Yocto Projectの文書「[Required Packages for the Build Host](https://docs.yoctoproject.org/ref-manual/system-requirements.html#required-packages-for-the-build-host)」にあります。
手順2のパッケージは、この一覧に近いものです。

Microsoftの文書は、Linuxのコマンドで作業するファイルを、速度のためにWSLのファイルシステムに置くよう勧めています（[Working across Windows and Linux file systems](https://learn.microsoft.com/en-us/windows/wsl/filesystems)）。
自作レイヤーはcloneした場所から参照されるので、Windowsのドライブ（`/mnt/c`）の下に置くと、パーミッションやシンボリックリンクの扱いでビルドが失敗することがあります。

WSL2は、既定ではホストのメモリの半分までしか使えません。
メモリの少ないPCでビルドがメモリ不足で落ちるときは、`.wslconfig`でWSL2のメモリの上限を上げるか、`kas`のymlの`local_conf_header`に`BB_NUMBER_THREADS`を追加して並列度を下げると回避できます。

&nbsp;

ビルドを続けるときと、失敗したときの手順は次のとおりです。

1. WSL2を開き直したときは、`~/yocto/repo`へ`cd`し、`source ~/kas-venv/bin/activate`と`export KAS_WORK_DIR="$HOME/yocto/work"`をもう一度実行する。
2. `kas build`が途中で失敗したときは、まず同じ`kas build`を打ち直す。
   終わったタスクは飛ばして、続きから再開する。
3. 同じ箇所で何度も止まるときは、そのレシピの`cleansstate`を実行してから打ち直す。

`cleansstate`のような`bitbake`のコマンドは、`kas shell`でビルド環境の中に入って実行します。
`kas shell`は、レイヤーを取得してビルド環境を作り、そこでシェルまたは`-c`のコマンドを実行します（[kasのshellプラグイン](https://kas.readthedocs.io/en/5.5/userguide/plugins.html)）。
私は`libidn2-native`のビルドが失敗したときに、次のコマンドで作業結果を消しました（パスは、`~/yocto/repo`からの相対パスです）。

```shell
kas shell kas/rock5c-jazzy.yml -c "bitbake -c cleansstate libidn2-native"
```

イメージを作るだけなら、`bitbake`のコマンドを自分で打たずに、`kas build`だけで済みます。

&nbsp;

ビルドにかかった時間の内訳（成功した回だけの時間、測定ノードを変えたときの作り直しの時間）は、付録Aの「[A.1.1 ビルドにかかった時間](#a-1-build-time)」に載せます。

測定ノードのソースを変えたときは、同じ`kas build`をもう一度実行します。
変わったレシピだけがビルドし直され、イメージが作り直されます。

&nbsp;

#### <a id="s2-2-2"></a>2.2.2 kasの設定ファイルと自作レイヤー

&nbsp;

ビルドの設定は、`kas`の設定ファイル`kas/rock5c-jazzy.yml`と、自作レイヤー`meta-ros2-rt-bench`に置きました。
ここでは主要な設定だけを示し、残りは付録Aの「[A.1 Yoctoのパラメータ](#a-1)」に載せます。

`kas/rock5c-jazzy.yml`は、6つのリポジトリのコミットを固定しています。
ブランチは、`bitbake`だけ`2.18`で、ほかは`wrynose`です。

<details>
<summary>固定した6つのリポジトリのコミット（クリックで開く）</summary>

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-2"></a>表2-2　固定した6つのリポジトリのコミット</em>

| リポジトリ | コミット | コミットを選んだ基準 |
|---|---|---|
| `openembedded-core` | `0f03c73` | Yocto 6.0.4のリリースノートのリビジョン |
| `bitbake` | `51fd94a` | 同上 |
| `meta-openembedded` | `f28a144` | `meta-ros`の`kas`の例（wrynose）と同じ |
| `meta-arm` | `673e8d7` | 2026-11-06時点の`wrynose`の先頭 |
| `meta-rockchip` | `9d02575` | 同上 |
| `meta-ros` | `3cf9bda` | 同上 |

使うレイヤーは、付録Aの「[A.1 Yoctoのパラメータ](#a-1)」の「レイヤーとコミット」に載せます。

distroは`meta-ros`の`ros2`を使うので、`poky`のdistroのレイヤー（`meta-yocto`リポジトリの`meta-poky`）は入れていません。

</details>

`kas/rock5c-jazzy.yml`の先頭で、マシン、distro、ビルドする対象を決めています。

```yaml:kas/rock5c-jazzy.yml
machine: rock-5c
distro: ros2
target: rt-bench-image
```

- **`machine: rock-5c`**：
  `meta-rockchip`にROCK 5Cの定義が無いので、自作レイヤーで定義した（この節の後半）
- **`distro: ros2`**：
  `meta-ros`のdistro。
  ROS 2のパッケージをビルドする設定が入っている
- **`target: rt-bench-image`**：
  自作レイヤーの測定用のイメージ（この節の後半）

`local.conf`に入れる設定は、`local_conf_header`に書いています。
initは`systemd`にし、rootでパスワード無しにSSHでログインできるようにしました。

<details>
<summary>kasのlocal_conf_headerの抜粋と説明（クリックで開く）</summary>

```yaml:kas/rock5c-jazzy.yml
local_conf_header:
  license: |
    ERROR_QA:remove = "license-exists"
  rm_work: |
    INHERIT += "rm_work"
  init: |
    DISTRO_FEATURES:append = " systemd usrmerge"
    INIT_MANAGER = "systemd"
  login: |
    IMAGE_FEATURES += "ssh-server-openssh allow-empty-password empty-root-password allow-root-login"
```

- **`init`**：
  initを`systemd`にする。
  ROS 2と測定用のサービスは`systemd`で管理する
- **`login`**：
  OpenSSHのサーバーを入れ、rootでパスワード無しにログインできるようにする。
  測定のスクリプトは、PCから`ssh`で動かす
- **`license`、`rm_work`**：
  ライセンスのQAのエラーを1つ外す設定と、ビルドが終わったレシピの作業ディレクトリを消す設定。
  働きと、製品に流用するときの注意は付録Aの「[A.1 Yoctoのパラメータ](#a-1)」に載せる

</details>

:::alert
この設定では、rootにパスワード無しでSSHログインできます。
測定用に、PCと直結した閉じたネットワークだけで使いました。
ほかのネットワークにつなぐ場合は、`empty-root-password`と`allow-empty-password`を外し、パスワードか公開鍵でログインする設定にする必要があります。
:::

ROCK 5Cのマシンの定義`rock-5c.conf`は、`meta-rockchip`のROCK 5Aの定義を元に作りました。
イメージのレシピ`rt-bench-image.bb`は、`meta-ros`の`ros-image-core`に、測定ツールと測定ノードを追加したものです。

<details>
<summary>マシンの定義rock-5c.confとイメージのレシピrt-bench-image.bb（クリックで開く）</summary>

SoCの共通部分（`rk3588s.inc`）を読み込み、デバイスツリーとU-Bootの設定をROCK 5C用にしています（コメントを除いた抜粋）。

```shell:conf/machine/rock-5c.conf
require conf/machine/include/rk3588s.inc

KERNEL_DEVICETREE = "rockchip/rk3588s-rock-5c.dtb"
MACHINE_ESSENTIAL_EXTRA_RRECOMMENDS += "kernel-modules"

UBOOT_MACHINE = "rock-5c-rk3588s_defconfig"
```

ROCK 5Cのデバイスツリー（`rk3588s-rock-5c.dts`）は、mainlineのカーネルでは6.13から入っています。
カーネルのモジュールを`MACHINE_ESSENTIAL_EXTRA_RRECOMMENDS`に入れた理由は、付録Aの「[A.3 ビルドと起動でつまずいた点と対処](#a-3)」で説明します。

イメージのレシピ`rt-bench-image.bb`の抜粋です。

```shell:recipes-core/images/rt-bench-image.bb
require recipes-core/images/ros-image-core.bb

IMAGE_INSTALL:append = " \
    rt-tests \
    stress-ng \
    trace-cmd \
    util-linux \
    procps \
    performance-test \
    python3 \
    rt-bench-network \
    rt-bench-m2 \
    rt-bench-m5 \
    libgpiod \
    libgpiod-tools \
    rtla \
"

IMAGE_INSTALL:remove = "connman"
```

追加したパッケージは、次の3種類です。

| 種類 | 入れたもの |
|---|---|
| <span style="white-space: nowrap">測定ツール</span> | `rt-tests`（`cyclictest`）、`stress-ng`、`trace-cmd`、`rtla`、`performance-test` |
| <span style="white-space: nowrap">測定ノード</span> | `rt-bench-m2`はROS 2タイマの周期のずれを、`rt-bench-m5`は外部入力への応答を測るプログラム。<br>どちらも自作レイヤーのレシピで、C++のソースをイメージのビルドの中でビルドする。<br>GPIOは`libgpiod`で扱う |
| <span style="white-space: nowrap">ネットワーク</span> | `rt-bench-network`は、PCと直結するための固定アドレスの設定。<br>説明は「[2.2.4 イメージの区画と起動の設定](#image-layout)」 |

`meta-ros`のdistroは、ネットワークの管理に`connman`をイメージに入れます。
`connman`は外し、ネットワークの設定は`systemd-networkd`にまとめました。
`connman`と一緒に入っていた`bluez5`、`wpa-supplicant`、`ofono`なども、イメージから無くなりました。

`performance-test`は、そのままではビルドできませんでした。
対処は、付録Aの「[A.3 ビルドと起動でつまずいた点と対処](#a-3)」で説明します。
パッケージの版の一覧は付録Aの「[A.1 Yoctoのパラメータ](#a-1)」に載せます。

</details>

&nbsp;

#### <a id="kernel-config"></a>2.2.3 標準とRTのカーネルの設定

&nbsp;

設定フラグメントは、自作レイヤーの`linux-yocto_%.bbappend`で追加します。
RTをビルドするときは、kasの設定ファイル`kas/preempt-rt.yml`を重ねて、`RT_BENCH_PREEMPT`を`rt`にします。

<details>
<summary>linux-yocto_%.bbappendとkas/preempt-rt.ymlの中身（クリックで開く）</summary>

`linux-yocto_%.bbappend`でやっていることは、次の2つです。

1. 共通の設定フラグメント（`bench-common.cfg`）を、標準とRTの両方に追加する
2. RTの設定フラグメント（`preempt-rt.cfg`）を、RTをビルドするときだけ追加する

```shell:linux-yocto_%.bbappend
# 設定フラグメント（.cfg）をこのレイヤーのfiles/から探す
FILESEXTRAPATHS:prepend := "${THISDIR}/files:"

COMPATIBLE_MACHINE:rock-5c = "rock-5c"

# 1. 標準とRTの両方に追加する
SRC_URI:append:rock-5c = " file://bench-common.cfg"

# 2. RT_BENCH_PREEMPT が rt のときだけ追加する（既定は standard）
RT_BENCH_PREEMPT ??= "standard"
SRC_URI:append:rock-5c = "${@' file://preempt-rt.cfg' if d.getVar('RT_BENCH_PREEMPT') == 'rt' else ''}"
```

要点は最後の行で、`RT_BENCH_PREEMPT`の値だけで、RTの設定フラグメントを入れるかどうかが決まります。

`kas/preempt-rt.yml`は次のとおりです。

```yaml:kas/preempt-rt.yml
local_conf_header:
  preempt_rt: |
    RT_BENCH_PREEMPT = "rt"
    TMPDIR = "${TOPDIR}/tmp-rt"
```

標準のビルドとの違いは、`RT_BENCH_PREEMPT`と出力先の`TMPDIR`の2行だけです。

</details>

2つの設定フラグメントの中身は次のとおりです。

- **`preempt-rt.cfg`（RTだけ）**：
  `CONFIG_PREEMPT_RT=y`の1行だけ。
  mainlineのカーネルは6.12から、設定だけでPREEMPT_RTを有効にできる
- **`bench-common.cfg`（標準とRTの両方）**：
  トレーサ、kprobes、`performance`ガバナ、CPUの隔離を有効にし、無線のドライバを外す。
  `PREEMPT_RT`は`CONFIG_EXPERT`に依存するので、`CONFIG_EXPERT=y`もここに置いている

<details>
<summary>bench-common.cfgの主な行と説明（クリックで開く）</summary>

設定の行だけを抜き出し、コメントを含む全文は付録Aの「[A.1 Yoctoのパラメータ](#a-1)」に載せます。

```shell:recipes-kernel/linux/files/bench-common.cfg
CONFIG_FTRACE=y
CONFIG_FUNCTION_TRACER=y
CONFIG_SCHED_TRACER=y
CONFIG_CPU_FREQ_GOV_PERFORMANCE=y
CONFIG_CPU_ISOLATION=y
CONFIG_KPROBES=y
CONFIG_TIMERLAT_TRACER=y
CONFIG_OSNOISE_TRACER=y
# CONFIG_WLAN is not set
# CONFIG_BT is not set
```

- **トレーサ**：
  `CONFIG_TIMERLAT_TRACER`と`CONFIG_OSNOISE_TRACER`を有効にした。
  検証編では、`rtla timerlat`で起床遅れの内訳を測る。
  `IRQSOFF_TRACER`は、標準とRTのどちらのカーネルでも測定に影響するので入れていない
- **`CONFIG_KPROBES`**：
  ROS 2の`tracetools`が`lttng-tools`を引き込む。
  その推奨パッケージの`lttng-modules`は、カーネル5.7以降ではkprobesを必要とする（[lttng-modulesのREADME](https://github.com/lttng/lttng-modules)）
- **`CONFIG_CPU_FREQ_GOV_PERFORMANCE`**：
  ガバナの`performance`を使えるようにした。
  測定のときは、このガバナでCPUの周波数を固定する。
  イメージの既定のガバナは`schedutil`のまま
- **`CONFIG_CPU_ISOLATION`**：
  検証編のCPUの隔離（`isolcpus`）に使う
- **`CONFIG_WLAN`、`CONFIG_BT`**：
  無線のドライバを外す。
  理由は「[1.3.5.1 無線を使えない状態にして検証した](#s1-3-5-1)」にある

</details>

このほか、`CONFIG_IKCONFIG_PROC=y`にして、実機で`/proc/config.gz`から設定を読めるようにしています。
タイマの設定は指定せず、既定のままです。
`NO_HZ_FULL`は、どちらのカーネルにも入れていません。

ボードで動いているカーネルがRTかどうかは、`uname -v`と`/proc/config.gz`で確かめます。
`/sys/kernel/realtime`は、`linux-yocto-rt`が当てる-rtパッチで追加されるもので、mainlineのPREEMPT_RTのカーネルにはありません。

```shell
uname -v                              # Yocto RTでは PREEMPT_RT と表示される
zcat /proc/config.gz | grep -E '^CONFIG_PREEMPT(_RT)?='
# Yocto標準: CONFIG_PREEMPT=y
# Yocto RT:  CONFIG_PREEMPT=y と CONFIG_PREEMPT_RT=y
```

&nbsp;

#### <a id="image-layout"></a>2.2.4 イメージの区画と起動の設定

&nbsp;

ボードは、U-Bootがrootfsの`extlinux.conf`を読んで起動し、PCとはEthernetの固定アドレスでつなぎます。

ビルドしてできる`.wic`は、GPTのディスクイメージです。
区画の構成は`meta-rockchip`の`rockchip.wks`のままで、主な区画は次の2つです。
区画の一覧は付録Aの「[A.1 Yoctoのパラメータ](#a-1)」に載せます。

- **U-Boot**：
  先頭側に入る。
  版は2026.01
- **rootfs**：
  9番目の区画に入る。
  ext4で、大きさは683.2MB。
  microSDに書いても広がらない

起動は次の順に進みます。

1. U-Bootが、rootfsの`/boot/extlinux/extlinux.conf`を読む。
2. `extlinux.conf`に従い、`/boot/fitImage`（カーネルとデバイスツリー）を起動する。

既定のカーネルの起動引数は、次のとおりです。

```text
root=PARTLABEL=rootfsA rootwait rw rootfstype=ext4 earlycon console=tty1 console=ttyS2,1500000n8
```

起動引数は`extlinux.conf`に書かれているので、変えるときはボード上の`extlinux.conf`を書き換えます。

シリアルコンソールは`ttyS2`で、速度は1,500,000bpsです。
Rockchipのボードで標準的なこの速度は、USB-UART変換アダプタによっては扱えません。
Radxaの文書は、CP210xやPL2303xのチップを使った製品の一部に、速度の制限があると書いています（[UART Serial Console](https://docs.radxa.com/en/rock5/rock5c/radxa-os/serial)）。
私は、FTDIのFT232RLを使ったDTECHのUSB-TTL変換ケーブル（3.3V）で、この速度で通信できました。
HDMI（`tty1`）からもログインできますが、HDMIのドライバはモジュールなので、起動の前半は画面に出ません。

![USB-UART変換ケーブルのジャンパ線をROCK 5Cのピンヘッダにつないだ写真](/img/robotics/ros/ros2-yocto-rt-serial-cable-header.jpg)
*<a id="fig-2-4"></a>図2-4　USB-UART変換ケーブルのジャンパ線を、ROCK 5Cのピンヘッダにつないだところ*

&nbsp;

ネットワークは、PCとEthernetで直結し、DHCPを使いません。
`rt-bench-network`のレシピが、`systemd-networkd`の設定ファイルをイメージに入れます。

```ini:recipes-connectivity/rt-bench-network/files/10-direct.network
[Match]
Name=eth0 end0

[Network]
Address=192.168.50.2/24
DHCP=no
```

PC側のNICは、同じ`192.168.50.0/24`の固定アドレスにします（私は`192.168.50.100`にしました）。
Windowsでは、ボードにつないだアダプターのIPv4の設定を手動にし、アドレス`192.168.50.100`、サブネットマスク`255.255.255.0`を入れます。
ゲートウェイとDNSは空のままにします。

無線モジュール（AIC8800）のドライバはmainlineのカーネルに無く、起動してもUSBのデバイスとして見えるだけです。
ネットワークのインターフェースは`eth0`と`lo`だけでした。

イメージの中の既定は、ガバナが`schedutil`、深いアイドル（cpuidleのstate1）が有効です。
測定のたびに無線モジュールをUSBの`authorized`で無効にする手順と、CPUの周波数や深いアイドルの設定は、検証編の「[3.1.6 実行時の調整](#runtime-tuning)」で説明します。

&nbsp;

#### <a id="s2-2-5"></a>2.2.5 microSDへの書き込みと初回起動の確認

&nbsp;

`.wic`をWindows側にコピーしてmicroSDに書き、起動したら`ssh`でつないで確認項目を確かめます。

できた`.wic`は、`KAS_WORK_DIR`の`build/tmp/deploy/images/rock-5c/`にあります（RTは`build/tmp-rt/deploy/images/rock-5c/`）。
`rt-bench-image-jazzy-rock-5c.rootfs.wic`は、日時付きのファイルへのリンクです。
実体をWindows側にコピーし、拡張子を`.img`にします。
コピー元とコピー先でSHA-256を求め、値が一致すること（コピーの途中で壊れていないこと）を確かめてから書き込みます。

WSL側でコピーし、ハッシュを求めます。

```shell
cd "$KAS_WORK_DIR/build/tmp/deploy/images/rock-5c"
SRC="$(readlink -f rt-bench-image-jazzy-rock-5c.rootfs.wic)"
sha256sum "$SRC"
mkdir -p /mnt/c/<書き出し先>
cp "$SRC" /mnt/c/<書き出し先>/rock5c-std.img
sha256sum /mnt/c/<書き出し先>/rock5c-std.img
```

Windows側でもPowerShellでコピー先のハッシュを求め、コピー元の値と同じことを確かめてから書き込みます。

```powershell
Get-FileHash <書き出し先>\rock5c-std.img -Algorithm SHA256
```

RTのときは、`cd`の`tmp`を`tmp-rt`に、出力のファイル名を`rock5c-rt.img`に替えます。
ハッシュの確認と書き込みは、標準と同じです。

起動までの手順は次のとおりです。

1. Windows側でbalenaEtcherを使い、`.img`をmicroSDに書き込む。
   書き込み後の検証は、有効にしたままにする。
2. eMMCのモジュールを外す。
   eMMCに別のブートローダーが入っていると、microSDより先にそちらから起動することがある。
3. microSDをボードに差し、PCとEthernetで直結して、USB-Cから給電する。
   シリアルコンソールには、U-Bootの表示の後に`Retrieving file: /boot/fitImage`が出る。
   カーネルの起動を経て、`rock-5c login:`が出るまで約1分かかった。
   理由は「[A.3 ビルドと起動でつまずいた点と対処](#a-3)」にある。
4. PCのPowerShellから`ssh root@192.168.50.2`でつなぐ（パスワードは不要）。
   すぐにつながらないときは、少し待つ。
   別の作業で`systemd-networkd`を再起動したときは、リンクが上がるまで約40秒かかった。
5. ボードの時刻は、必要ならPCのPowerShellから次のコマンドで合わせる。
   ボードにはRTCの時刻が残らず、起動するたびに2026-03-13に戻る。
   直結では外のNTPサーバーにも届かない。
   測定の値は時刻の差から求めるので、時刻がずれていても値は変わらない。
   本記事のYoctoの測定は、時刻を合わせないまま行った。

```powershell
$t = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss"); ssh root@192.168.50.2 "date -u -s '$t'"
```

Yocto標準、Yocto RT、UbuntuのmicroSDを差し替えると、同じ`192.168.50.2`で別のホスト鍵のボードにつなぐことになり、`ssh`が接続を拒否することがあります。
そのときは、PCで`ssh-keygen -R 192.168.50.2`を実行して、古い鍵を消してからつなぎ直します。

`ros2`と`perf_test`は、先に`. /opt/ros/jazzy/setup.sh`を実行してから動かします。
実行しないと、ライブラリが見つからずに失敗します。

起動した後は、カーネル、起動引数、設定、CPUの構成、cpufreq、温度、`cyclictest`、ROS 2、`perf_test`の9項目を確かめました。

<details>
<summary>初回起動の確認項目と結果（クリックで開く）</summary>

- **カーネル**：
  `uname -a`
  `6.18.52-yocto-standard-00160-g364c4b44ab2d`が表示される。RTでは`PREEMPT_RT`も表示される
- **起動引数**：
  `cat /proc/cmdline`
  「[2.2.4 イメージの区画と起動の設定](#image-layout)」で示した既定の起動引数になっている
- **設定**：
  `zcat /proc/config.gz`
  ビルドした`.config`（`$KAS_WORK_DIR/build/tmp/work/rock_5c-oe-linux/linux-yocto/6.18.52+git/linux-rock_5c-standard-build/.config`。RTは`tmp`を`tmp-rt`に読み替える）と差が無い
- **CPUの構成**：
  `cat /sys/devices/system/cpu/cpu*/cpu_capacity`
  cpu0〜3が397（Cortex-A55）、cpu4〜7が1024（Cortex-A76）
- **cpufreq**：
  `cat /sys/devices/system/cpu/cpufreq/policy*/related_cpus`
  `0 1 2 3`、`4 5`、`6 7`の3つ
- **温度**：
  `cat /sys/class/thermal/thermal_zone*/temp`
  7つのセンサーの値が読める
- **`cyclictest`**：
  `cyclictest --help`
  `cyclictest V 2.10`が表示される
- **ROS 2**：
  `ros2 topic list`
  `/parameter_events`と`/rosout`が表示される
- **`perf_test`**：
  `perf_test --help`
  `USAGE:`が表示される

</details>

&nbsp;

### 2.3 Ubuntuを測定できる状態にする

&nbsp;

Ubuntuは、ubuntu-rockchipのUbuntu 24.04 serverのイメージを、カーネルを替えずに使います。
イメージをmicroSDに書く前に編集し、起動した後にROS 2と測定ツールを追加しました。
Ubuntuについて載せるのは、何を設定したかの内容だけです。
イメージの編集の手順（コマンド）は載せません。

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [2.3.1 使ったイメージと編集の内容](#s2-3-1) | ubuntu-rockchipのイメージと、書き込む前の編集 |
| [2.3.2 無線ドライバを読み込ませない](#s2-3-2) | 無線モジュールのドライバを止める設定 |
| [2.3.3 書き込みと初回起動の確認](#s2-3-3) | 書き込みの手順と、起動した後の確認項目 |
| [2.3.4 追加したソフトウェア](#s2-3-4) | ROS 2、測定ツール、`libgpiod` v2、測定ノード |

&nbsp;

#### <a id="s2-3-1"></a>2.3.1 使ったイメージと編集の内容

&nbsp;

カーネルは`6.1.0-1025-rockchip`（Rockchip BSP）で、プリエンプションの方式はPREEMPT_VOLUNTARYです。
Yoctoとの違いは、検証編の「[3.1 測定の条件と方法](#31-測定の条件と方法)」の条件表にまとめます。

元の`.img.xz`を展開し、WSL2のUbuntu 24.04でloopマウントして編集しました。
編集したのは、無線ドライバの読み込みの停止、PCとEthernetで直結するためのネットワーク、`ssh`のログイン、ホスト名、自動更新の停止です。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-3"></a>表2-3　使ったイメージと編集の内容</em>

| 項目 | 値・編集の内容 |
|---|---|
| 元のイメージ | ubuntu-rockchip v2.4.0（2024-10-23）の`ubuntu-24.04-preinstalled-server-arm64-rock-5c.img.xz`（1,111,697,220バイト）。SHA-256はリリースの値と一致した |
| 編集済みのイメージ | `ubuntu-24.04-server-rock-5c-rtbench.img`（4,820,303,872バイト）。SHA-256は`34ae3ee5…5a5e`。<br>全文は「[A.2 Ubuntuのパラメータ](#a-2)」 |
| イメージの区画 | cloud-initの種（ラベル`CIDATA`、FAT、4MB）とルート（ext4、4.5GB） |
| 無線の停止 | modprobeの`blacklist`と`install … /bin/false`、カーネルの起動引数`module_blacklist=`、`wpa_supplicant`と`bluetooth`のmask |
| ネットワーク | `en*`と`eth*`に`192.168.50.2/24`を固定。DHCP、ゲートウェイ、DNSは無し |
| ログイン | `ssh`の公開鍵を`root`と`ubuntu`に登録。シリアルコンソール用の予備のパスワードを`ubuntu`に設定 |
| ホスト名 | `rock-5c-ubuntu` |
| 自動更新 | `apt`の定期実行と`unattended-upgrades`などを停止（mask） |

ネットワークの設定は、Yoctoの`10-direct.network`と同じ内容です。
有線のインターフェースの名前は、実機では`end1`でした（`en*`に一致します）。
PC側のNICは、Yoctoと同じ`192.168.50.0/24`の固定アドレスにします。

&nbsp;

#### <a id="s2-3-2"></a>2.3.2 無線ドライバを読み込ませない

&nbsp;

ubuntu-rockchipのイメージにはAIC8800のドライバとfirmwareが入っていて、そのまま起動すると、USBの`a69c:8d80`を認識した時点でドライバが自動で読み込まれます。
そのため、編集済みのイメージでは、次の3層でドライバを止めました。

1. **modprobeの`blacklist`**：
   `/etc/modprobe.d/rtbench-no-wireless.conf`に、AIC8800のドライバ6個とBluetoothの転送ドライバ10個を`blacklist`する。
   `blacklist`は、デバイスのIDによる自動の読み込みを止める。
2. **modprobeの`install <名前> /bin/false`**：
   同じファイルで、名前を指定した`modprobe`も失敗させる。
3. **カーネルの起動引数`module_blacklist=`**：
   カーネル自身が、同じ16個のドライバの読み込みを拒否する。
   `/etc/kernel/cmdline`と`/boot/extlinux/extlinux.conf`の両方に入れる。

あわせて、`wpa_supplicant.service`と`bluetooth.service`をmaskしました。
`cfg80211`、`mac80211`、`bluetooth`のコアはカーネルに組み込まれていて止められませんが、ドライバが無いので、無線のインターフェースは作られません。
`blacklist`の全文は付録Aの「[A.2 Ubuntuのパラメータ](#a-2)」に載せます。

これが第1段で、測定のたびに無線モジュールのUSBの`authorized`に0を書く第2段は、検証編の「[3.1.6 実行時の調整](#runtime-tuning)」で説明します。

&nbsp;

#### <a id="s2-3-3"></a>2.3.3 書き込みと初回起動の確認

&nbsp;

編集したイメージは、次の手順で書き込んで起動を確かめます。

1. 編集済みの`.img`のSHA-256を、WSL2の`sha256sum`とPowerShellの`Get-FileHash -Algorithm SHA256 <パス>`で求め、同じ値であることを確かめる（PCにコピーする途中で壊れていないかの確認）。
2. balenaEtcherの「Flash from file」で、`.xz`ではなく編集済みの`.img`を選び、microSDに書き込む。
   元の`.xz`には、無線の`blacklist`が無い。
3. microSDをボードに差し、PCとEthernetで直結して給電する。
   初回は`cloud-init`が鍵の生成と設定を行うので、`ssh`がつながるまで数分かかる。
4. PCから`ssh root@192.168.50.2`でつなぐ。
   シリアルコンソール（`ttyS2`、1,500,000bps）からも入れる。
5. 時刻は、必要ならYoctoのときと同じコマンドで合わせる（ボードにはRTCの時刻が残らない）。

無線のドライバが読み込まれていないことは、起動後に次のコマンドで確かめます。

```shell
lsmod | grep -iE 'aic|btusb|hci_uart|rtk_bt'   # 何も出ない
cat /proc/cmdline | tr ' ' '\n' | grep module_blacklist
ip -br link                                    # lo と有線だけ
```

実機では、`ip -br link`に出たのは`lo`と有線の`end1`だけで、無線のインターフェースは現れませんでした。
Ubuntuの測定中に集めたカーネルのログ80本にも、AIC8800のドライバの登録、`wlan0`、`hci0`、firmwareの読み込みの行はありません。
電波が出ていないことは、ドライバが無いことからの推論です。

&nbsp;

#### <a id="s2-3-4"></a>2.3.4 追加したソフトウェア

&nbsp;

Ubuntuには、ROS 2 Jazzy、測定ツール、測定ノードを追加しました。
ボードはインターネットにつながないので、PCで集めたarm64の.debをボードに送り、ローカルのaptリポジトリから入れています。
libgpiod v2と測定ノードは、ボードでビルドしました。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-2-4"></a>表2-4　Ubuntuに追加したソフトウェア</em>

| 種別 | 入れたもの | 版 | 入れ方 |
|---|---|---|---|
| ROS 2 | `ros-jazzy-ros-base` | `rclcpp` 28.1.23、Fast DDS（`fastrtps`）2.14.7 | aptの.deb（packages.ros.org） |
| ROS 2の測定ツール | `ros-jazzy-performance-test` | 2.3.0 | aptの.deb |
| ROS 2の開発 | `ros-dev-tools`（`colcon`など） | | aptの.deb |
| 測定ツール | `rt-tests`、`stress-ng` | `rt-tests` 2.5、`stress-ng` 0.17.06 | aptの.deb |
| 測定ツール（イメージに入っているもの） | `trace-cmd` | | イメージのまま |
| ビルド | `cmake`、`git`、`pkg-config`、`autoconf`、`automake`、`libtool`、`autoconf-archive`、`python3-dev` | | aptの.deb |
| GPIO | `libgpiod` | 2.3.2（v2） | ソースからビルドして`/usr/local`に入れる |
| 測定ノード | `rt-bench-m2`、`rt-bench-m5` | | `colcon`でビルド（`CMAKE_BUILD_TYPE=Release`） |

.debは、PCで依存の解決まで含めて440個（147MB）を集めました。
ROSのリポジトリは日々更新されるので、同じ版を入れ直すには、集めた.debを保管しておく必要があります。

<details>
<summary>.debを集めてボードに入れる手順（クリックで開く）</summary>

PCのWSL2（amd64のUbuntu 24.04）で、作業ディレクトリ`debs-arm64`に、arm64専用のaptの設定を作り、`APT_CONFIG`で切り替えて.debを集めます。
WSLの`/etc/apt`は変更しません。
`apt-get install -d`は、イメージの`/var/lib/dpkg/status`を元にして、足りないものだけを取ります。

1. イメージのルートの`/var/lib/dpkg/status`を、作業ディレクトリ`debs-arm64`の中にコピーする。
2. `debs-arm64`の中にarm64用の`sources.list`を作り、Ubuntuの`noble`、`noble-updates`、`noble-security`（`ports.ubuntu.com`）とROSの`noble`（`packages.ros.org/ros2/ubuntu`）を書く。
3. `APT_CONFIG`を切り替えて、`apt-get update`と`apt-get install -y -d --no-install-recommends <パッケージ>`を実行し、.debを集める（`<パッケージ>`は、付録Aの「[A.2 Ubuntuのパラメータ](#a-2)」の.debの一覧に書いた、名前を指定したものと同じ）。
4. 集めたディレクトリ（`debs-arm64`）の中で、`apt-ftparchive packages . > Packages`でaptのリポジトリ用の`Packages`を作る（`apt-ftparchive`は`apt-utils`のコマンド。無いときはPC側で`sudo apt-get install -y apt-utils`で入れる）。

ボードには`scp -r debs-arm64 root@192.168.50.2:/root/debs`で送り（送り先の名前を`debs`にする）、ローカルのリポジトリだけを見るaptの設定で入れます。

```shell
echo 'deb [trusted=yes] file:/root/debs ./' > /root/apt-local.list
cat > /root/apt-local.conf <<'EOF'
Dir::Etc::sourcelist "/root/apt-local.list";
Dir::Etc::sourceparts "/dev/null";
EOF
export APT_CONFIG=/root/apt-local.conf
apt-get update
apt-get install -y --no-install-recommends ros-jazzy-ros-base ros-jazzy-performance-test ros-dev-tools rt-tests stress-ng cmake git pkg-config autoconf automake libtool autoconf-archive python3-dev
unset APT_CONFIG
```

`[trusted=yes]`は、ボードで署名を検証しない設定です。
署名は、PCで`apt-get update`したときに、UbuntuとROSのキーで検証しています。
パッケージの取得元は付録Aの「[A.2 Ubuntuのパラメータ](#a-2)」に載せます。

</details>

libgpiod v2は、ソースからビルドして入れました。

| 観点 | libgpiod v2について |
|---|---|
| <span style="white-space: nowrap">理由</span> | 測定ノードはlibgpiod v2のAPIで書かれていて、aptの版は1.6.3（v1） |
| <span style="white-space: nowrap">入れ方</span> | リリースの`libgpiod-2.3.2.tar.xz`を、.debと一緒に`scp`でボードの`/root`へ送り、`/root`で展開してビルドし、`/usr/local`に入れた |
| <span style="white-space: nowrap">注意</span> | `libgpiod-dev`は入れない（入れるとv1のヘッダが先に見つかる） |

```shell
tar xf libgpiod-2.3.2.tar.xz && cd libgpiod-2.3.2
./configure --prefix=/usr/local --enable-tools=no --enable-bindings-cxx=no --enable-bindings-python=no
make -j8 && make install && ldconfig
pkg-config --modversion libgpiod        # 2.3.2。1.6.3 が出たら v1 の libgpiod-dev が入っている
```

測定ノード（`rt-bench-m2`、`rt-bench-m5`）のソースには、Yoctoのレシピの`files/`の中身をそのまま使い、ボードで`colcon build`しました。

- **順序**：
  ノードの`package.xml`にはlibgpiodとpkg-configの依存を書いていないので、`rosdep`では入らない。
  上のlibgpiod v2を先に入れ、`. /opt/ros/jazzy/setup.sh`を実行してから`colcon build`する（実行しないと`rclcpp`が見つからない）
- **ビルドの種類**：
  `Release`（`-O2 -DNDEBUG`）で、`-mcpu`は無指定
- **`perf_test`**：
  `ros-jazzy-performance-test`のパッケージで`/opt/ros/jazzy/lib/performance_test/`に入る

Ubuntuのカーネルには`CONFIG_TIMERLAT_TRACER`と`CONFIG_OSNOISE_TRACER`が無いので、`rtla`を入れても`timerlat`は動きません。
tracefsを直接使っても、`available_tracers`に`timerlat`が出ません。
そのため、Ubuntuでは起床遅れの内訳（`rtla timerlat`）を測りません。

&nbsp;

準備編では、3つのOSを、同じ測定ができる状態にしました。
3つのOSで違うまま残った条件（カーネルの版と方式、設定、ツールの版）は、検証編の「[3.1 測定の条件と方法](#31-測定の条件と方法)」の条件表にまとめています。
結果は、検証編の「[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)」から読めます。

&nbsp;

## 3. 検証編

&nbsp;

検証編では、3つのOSを同じ条件で測った結果と、そこから言えることを説明します。
次の順に進みます。

1. 「[3.1 測定の条件と方法](#31-測定の条件と方法)」で、用語、条件、測り方を説明します。
2. 「[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)」で、3つのOSを、チューニングを加えない状態で比べます。
3. 「[3.3 結果：Yocto RTのチューニング](#33-結果：yocto-rtのチューニング)」で、Yocto RTに手を加えたときの差を見ます。
4. 「[3.4 考察](#34-考察)」で、差が出た理由と出なかった理由を整理します。
5. 「[3.5 OSの選び方](#35-osの選び方)」で、遅れの許容値ごとの選び方、構築と保守の違い、Ubuntuで足りないときの次の手を示します。
6. 「[3.6 まとめと注意点](#36-まとめと注意点)」で、結論と、結果の前提と測っていないことをまとめます。

&nbsp;

### 3.1 測定の条件と方法

&nbsp;

[準備編](#2-準備編)で作った3つのOSを、次の条件と方法で測りました。

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [3.1.1 遅れとずれの定義](#definitions) | レイテンシ、ジッタ、観測した最大の使い分け |
| [3.1.2 プリエンプションの方式と優先度が要る理由](#preemption) | 3つのプリエンプションの方式と、優先度の役割 |
| [3.1.3 CPUの設定にかかわる用語](#s3-1-3) | CPUの周波数、深いアイドル、CPUの隔離 |
| [3.1.4 ハードウェアと配線](#s3-1-4) | ボード、パルス源、オシロスコープのつなぎ方 |
| [3.1.5 3つのOSで同じ条件と違う条件](#conditions) | 3つのOSの条件表 |
| [3.1.6 実行時の調整](#runtime-tuning) | 測定のたびに設定した周波数、深いアイドル、負荷、CPUの置き方 |
| [3.1.7 優先度の付け方](#s3-1-7) | SCHED_FIFOと`mlockall`の付け方 |
| [3.1.8 5つの測定と測定経路](#s3-1-8) | 5つの測定のコマンドと、測る経路 |
| [3.1.9 負荷と測定の時間と回数](#s3-1-9) | 負荷の条件、1回の長さ、回数、測る順番 |
| [3.1.10 表の数値の集計のしかた](#aggregation) | 範囲の出し方と、最初の周期・先頭の1件の扱い |

&nbsp;

#### <a id="definitions"></a>3.1.1 遅れとずれの定義

&nbsp;

この記事では、次の2つの言葉を使い分けます。

- **レイテンシ（遅れ）**：
  起こす、送る、応答するといった処理を頼んでから、実際に動き出す、届く、応答するまでの時間
- **ジッタ（ずれ）**：
  周期的な処理が、規定の周期からずれる量。
  本記事ではROS 2タイマの周期のずれだけを指し、隣り合う2回のコールバックの間隔と、規定の周期1msとの差の絶対値で表します。

ずれは隣り合う2回の間隔で測るので、遅れたコールバックの次の周期は、遅れを取り戻して短くなることがあります。その分もずれに数えます。
たとえば、ずれが900µsに達して間隔が1.9msになると、次の間隔は0.1msまで縮むことがあり、どちらのずれも1ms未満です。

![900µs遅れたコールバックの間隔は1.9msになり、次の回が本来の時刻の近くで呼ばれると間隔は0.1msに縮む。どちらのずれも0.9msで、1ms未満になる](/img/robotics/ros/ros2-yocto-rt-jitter-catchup.png)
*<a id="fig-3-1"></a>図3-1　遅れたコールバックの次に短い間隔が来る例（模式図。値は例）。破線は規定の周期の時刻、縦の棒はコールバックが呼ばれた時刻*

そのため、ずれの最大が1ms未満という基準は、短い間隔でコールバックが続けて動くことまでは見ていません。
コールバックの中でGPIOを操作するシステムコールを呼んでから時刻を記録するので、その時間のばらつきもずれに入ります。
そのため、ずれは`cyclictest`の起床遅れとは別の量です。
ずれが一定の大きさを超えた周期の数も、遅れが起きた回数とは一致しません。

要件で決めた遅れの許容値と比べるには、本来、遅れが超えない上限（最悪値）が必要です。
最悪値は必ず観測した最大以上になります。
観測した最大の定義は「[1.3.4 本記事で使う言葉](#terms)」にあります。
そのため、観測した最大は最悪値の下限の目安にはなりますが、上限を保証する値ではありません。

&nbsp;

#### <a id="preemption"></a>3.1.2 プリエンプションの方式と優先度が要る理由

&nbsp;

優先度を付けない（SCHED_OTHER）プロセスは、PREEMPT_RTのカーネルでも、ほかのプロセスと同じ順番でCPUを待ちます。
PREEMPT_RTの効果を見るには、測定するプログラムに優先度（SCHED_FIFO）を付ける必要があります。

[カーネルの`Kconfig.preempt`](https://raw.githubusercontent.com/torvalds/linux/v6.18/kernel/Kconfig.preempt)の説明では、本記事で出てくる3つの方式は次のように違います。

- **PREEMPT_VOLUNTARY**：
  カーネルの中では、切り替えてよいと決めた場所だけで切り替える。
  Ubuntuのカーネルが使う
- **PREEMPT**：
  カーネルの中でも、ロックを持っていない場所なら切り替える。
  Yocto標準のカーネルが使う
- **PREEMPT_RT**：
  ロックの多くも中断できるようにする。
  割り込みの処理の多くとsoftirqをカーネルのスレッドで動かし、スレッドの優先度で順番を決める。
  spinlockの多くは、優先度継承のある眠れるロックに置き換える。
  Yocto RTのカーネルが使う

「[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)」のとおり、優先度なしでは、Yocto RTでもROS 2タイマのずれの最大はms単位でした。

&nbsp;

#### <a id="s3-1-3"></a>3.1.3 CPUの設定にかかわる用語

&nbsp;

測定の結果に影響するCPUの設定は次の3つで、どれもカーネルの標準の仕組みです。

- **周波数とガバナ**：
  ガバナは、CPUの周波数を負荷に合わせて変えるカーネルの仕組み。
  `performance`ガバナにして最小と最大の周波数を同じ値にすると、周波数が固定される。
  周波数が切り替わっている間の遅れも、測定の遅れに混ざる
- **深いアイドル**：
  使っていないCPUを、電力を下げた状態に入れる仕組み。
  本記事ではcpuidleのstate1を指す。
  この状態から戻るまでに時間がかかるので、割り込みへの応答が遅くなることがある。
  sysfsで無効にするか、`/dev/cpu_dma_latency`に0を書いたまま開いておくと、入らなくなる
- **CPUの隔離**：
  起動引数の`isolcpus`と`irqaffinity`で、指定したCPUにスケジューラの負荷分散と既定の割り込みが来ないようにする。
  隔離したCPUには、`taskset`で指定したプロセスだけを置く

fair serverは、優先度ありのタスクがCPUを使い続けても、優先度なしのタスクが動ける時間をCPUごとに取っておくカーネルの仕組みで、Yoctoのカーネル6.18ではCPUごとの`runtime`が50ms（50,000,000ns）でした。
参考にした文書は次のとおりです。

- **カーネルの文書**：
  [CPUfreq](https://docs.kernel.org/admin-guide/pm/cpufreq.html)、[CPUidle](https://docs.kernel.org/admin-guide/pm/cpuidle.html)、[PM QoSのインターフェース](https://docs.kernel.org/power/pm_qos_interface.html)、[起動引数の`isolcpus`と`irqaffinity`](https://docs.kernel.org/admin-guide/kernel-parameters.html)
- **スケジューリングの方針と優先度**：
  [`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html)

&nbsp;

#### <a id="s3-1-4"></a>3.1.4 ハードウェアと配線

&nbsp;

microSDを差し替えて、3つのOSを同じROCK 5Cで測りました。
microSDは、どのOSも同じ型番のSanDisk Extreme 64GBです。

| 機材 | 使ったもの・つなぎ方 |
|---|---|
| <span style="white-space: nowrap">冷却</span> | ヒートシンクだけで冷やし、ファンは付けていない |
| <span style="white-space: nowrap">PCとの接続</span> | Ethernetで直結し、`ssh`で操作する |
| <span style="white-space: nowrap">外部入力のパルス源</span> | Arduino Uno互換機。<br>パルスは幅50µsで、間隔は10msに0〜2msの乱数を足した値。<br>5Vのパルスを5kΩと10kΩの抵抗で分圧し、ボードのピン38に入れる。<br>Highの実測は約2.9Vで、USB給電のUnoの出力電圧とピン38の内部プルダウンの影響を含む |
| <span style="white-space: nowrap">応答のピン</span> | ピン40 |
| <span style="white-space: nowrap">オシロスコープ</span> | Rigol DHO804。外部入力への応答の較正にだけ使う |

![PCとROCK 5CはEthernetで直結し、Unoのパルスを分圧してピン38に入れ、ピン40の応答とピン38をオシロスコープで見る](/img/robotics/ros/ros2-yocto-rt-diagram-wiring-overview.png)
*<a id="fig-3-2"></a>図3-2　測定の機材のつなぎ方*

回路図は次のとおりです。
ピンの番号と名前は、Radxaの[40 PIN GPIO Header](https://docs.radxa.com/en/rock5/rock5c/hardware-design/hardware-interface#gpio-pinout)の表のとおりです。

![Arduino Uno互換機のD8から、5kΩと10kΩで分圧してROCK 5Cのピン38に入れ、ピン40の応答をオシロスコープで見る回路図](/img/robotics/ros/ros2-yocto-rt-wiring-schematic.png)
*<a id="fig-3-3"></a>図3-3　外部入力への応答の測定の回路図*

&nbsp;

#### <a id="conditions"></a>3.1.5 3つのOSで同じ条件と違う条件

&nbsp;

3つのOSで同一と言えるのは、周波数、ガバナ、深いアイドル、無線モジュールの無効化、測定のコマンドラインまでです。
カーネルの系統と版、プリエンプションの方式、メモリとデバッグのカーネル設定、配布物は違います。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-1"></a>表3-1　3つのOSでそろえた条件</em>

| 項目 | そろえた内容 |
|---|---|
| CPUの周波数 | A55が1.2GHz、A76が1.416GHz、`performance`で固定 |
| 深いアイドル | 無効 |
| 無線モジュール | 測定の前にUSBの`authorized`に0を書く。<br>ドライバは、Ubuntuは起動引数で止め、Yoctoはカーネルから外した |
| 測定のコマンドライン | 3つのOSで同じ |
| `CONFIG_PREEMPT_DYNAMIC` | どのOSも無し。起動引数でプリエンプションの方式を変えられない |

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-2"></a>表3-2　3つのOSで違う条件</em>

| 項目 | Ubuntu | Yocto標準・Yocto RT |
|---|---|---|
| 負荷の強さ。負荷ありのROS 2タイマの測定中に`stress-ng`が数えたI/O処理の回数（bogo-ops/s） | 1,268〜1,292 | 標準は2,047〜3,041、RTは2,318〜2,714 |
| Unoが出したパルス数 | 27,166 | 27,151 |
| カーネル | `6.1.0-1025-rockchip` | `6.18.52` |
| プリエンプションの方式 | PREEMPT_VOLUNTARY | 標準はPREEMPT、RTはPREEMPT_RT |
| 通常のタスクのスケジューラ | 6.1のCFS | 6.18のEEVDF |
| Transparent Huge Pages | 無効 | 標準は`ALWAYS`で有効、RTは無効 |
| `CONFIG_DEBUG_SPINLOCK` | 有効 | 無効 |
| 起動引数 | 無線のドライバを止める指定、`cgroup_enable=memory`などのcgroupの指定 | rootfsとコンソールの指定だけ。隔離した構成は`isolcpus`と`irqaffinity`を追加する |
| `CONFIG_HZ` | 300 | 250 |
| ツールの版 | `stress-ng` 0.17.06、`rt-tests` 2.5、glibc 2.39、`libgpiod` 2.3.2 | `stress-ng` 0.20.01、`rt-tests` 2.10、glibc 2.43、`libgpiod` 2.2.4 |
| ROS 2のビルド | aptの.deb、`rclcpp` 28.1.23<br>GCC 13系 | Yoctoでのビルド、`rclcpp` 28.1.22<br>GCC 15系 |
| 実行中のサービス数 | 20 | 12〜13 |
| 測定した時期 | 2026-11-23 06:17〜09:55 | 標準は2026-11-22 00:01〜08:08、RTは同日10:18〜17:56 |
| 最高温度 | 60.1〜66.5°C | 標準は64.7〜74.8°C、RTは68.4〜75.8°C |

違う条件のうち、結果の読み方にかかわるものは次のとおりです。

- 負荷の強さはUbuntuが小さく、最高温度もUbuntuが低い
- Unoが出したパルス数の差は小さい
- スケジューラの違いは、優先度なしの比較に入る
- Ubuntuと2つのYoctoは、別の起動と時間帯に測った

CFSとEEVDFは、どちらも優先度なしのタスクを受け持つスケジューラの実装です。

&nbsp;

#### <a id="runtime-tuning"></a>3.1.6 実行時の調整

&nbsp;

イメージに入れていない実行時の調整は、自作のスクリプト`board_prep.sh`と`rb_board.sh`が測定のたびに設定しました。
ボードを再起動すると、元の状態に戻ります。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-3"></a>表3-3　実行時の調整</em>

| 項目 | 設定した値 | 設定のしかた |
|---|---|---|
| ガバナ | 全CPUのpolicy 0、4、6で`performance` | sysfsに書く |
| 周波数 | A55は1,200,000kHz、A76は1,416,000kHz | `scaling_min_freq`と`scaling_max_freq`を同じ値にする |
| 深いアイドル | 全CPUのcpuidle state1を無効 | `state1/disable`に1を書く |
| 無線モジュール | USBの`a69c:8d80`を無効 | `authorized`に0を書く |
| 負荷 | `stress-ng --cpu 8 --cpu-method matrixprod --vm 2 --vm-bytes 512M --io 1` | 測定の前に起動し、測定中は動かし続ける |
| 優先度あり | SCHED_FIFOの優先度80 | `chrt -f 80`で起動し、プログラムに`--mlockall`を渡す。<br>`perf_test`には渡していない |
| 優先度なし | SCHED_OTHER | `ros2 run`と同じ既定の状態で起動する |
| CPUの置き方 | 測定するプログラムは、プログラムごとにCPU4かCPU5。隔離した構成はCPU6・7、負荷はCPU0〜5 | `taskset -c` |

##### <a id="s3-1-6-1"></a>3.1.6.1 CPUの置き方

&nbsp;

測定ごとのCPUの置き方は次のとおりです。
コマンドの全文は付録Bの「[B.1 測定条件の全文](#b-commands)」にあります。

| 測定 | CPUの置き方 |
|---|---|
| <span style="white-space: nowrap">カーネルの起床遅れ</span> | `cyclictest`が全CPUに1スレッドずつ、8スレッド |
| <span style="white-space: nowrap">ROS 2タイマのずれ</span> | CPU4 |
| <span style="white-space: nowrap">OSだけの応答</span> | CPU4 |
| <span style="white-space: nowrap">ROS 2メッセージの遅れ</span> | 送信側はCPU4、受信側はCPU5 |
| <span style="white-space: nowrap">ROS 2経由の応答</span> | 入力側はCPU4、出力側はCPU5 |
| <span style="white-space: nowrap">Yoctoの隔離した構成</span> | CPU6・7。タイマのずれはCPU6の1つだけ |

##### <a id="s3-1-6-2"></a>3.1.6.2 周波数の固定とサーマルスロットリング

&nbsp;

ヒートシンクだけで全力の負荷をかけると、35秒でサーマルスロットリングが起き、14分で95.7°Cになりました。
そのため、SoCの上限（A76が2.4GHz、A55が1.8GHz）より低い、A76が1.416GHz、A55が1.2GHzに固定しました。
固定した周波数では、30分の全力の負荷で最高76.7°Cでした。

本測定の全369測定で、`cpufreq`の冷却デバイスが周波数を下げる段階は、測定中ずっと0のままでした。

##### <a id="s3-1-6-3"></a>3.1.6.3 深いアイドル

&nbsp;

深いアイドルは、外部入力への応答に影響しました。

- **試運転の1回**：
  深いアイドルを無効にすると、応答の遅れが127µsから17µsになった。
  127µsは下の波形の値
- **本測定**：
  隔離した構成の負荷ありでも、OSだけの応答の平均は深いアイドルの有無で大きく変わった。
  詳しくは「[3.3.2 隔離以外の3つの手](#other-tuning)」にある

![外部入力への応答をオシロスコープで見た波形](/img/robotics/ros/ros2-yocto-rt-scope-external-input.png)
*<a id="fig-3-4"></a>図3-4　外部入力への応答をオシロスコープで見た例。Yocto標準、優先度あり、負荷なし、深いアイドルが有効な状態の試運転で、トリガがかかった1回の波形。最大値ではない*

&nbsp;

#### <a id="s3-1-7"></a>3.1.7 優先度の付け方

&nbsp;

優先度は、プロセスごとに`chrt -f 80`で付けました。
測定するプログラムの中では`sched_setscheduler`を呼びません。

- **スレッドの方針**：
  起動した後に作られるスレッドも、DDSのスレッドを含めて、同じスケジューリングの方針を継ぐ。
  ROS 2タイマの測定の`m2_node`では、プロセスの15スレッドがすべてSCHED_FIFOの優先度80で、測定に使ったCPUだけで動いていた
- **同じ優先度のスレッド**：
  同じ優先度のSCHED_FIFOのスレッドどうしは互いを中断しないので、DDSのスレッドが動いている間は、タイマのコールバックが待つことがある
- **割り込みスレッドとの上下**：
  優先度80は、カーネルの割り込みスレッドより上。
  Yocto標準の試運転で見た割り込みスレッドは、SCHED_FIFOの50だった。
  優先度を決めるときは、測定するスレッドを割り込みスレッドより上に置くか下に置くかを先に決める
- **RTスロットリング**：
  優先度ありのタスクが1秒のうちに使えるCPUの時間に、上限を設けるカーネルの設定。
  `sched_rt_runtime_us`は既定の950000（0.95秒）のまま使った。
  値は起動の2分後に読み取った。
  スロットリングが働くと50ms規模で止まるが、優先度ありの測定の最大はどれも50msより小さく、働いた跡は見えない
- **root以外で使う場合**：
  本記事の測定はrootで動かした。
  root以外で`chrt -f`を使うときの制限`RLIMIT_RTPRIO`と`RLIMIT_MEMLOCK`と、自分のノードで`mlockall`を呼ぶ方法は、[`mlockall(2)`](https://man7.org/linux/man-pages/man2/mlockall.2.html)と[`sched(7)`](https://man7.org/linux/man-pages/man7/sched.7.html)、[`limits.conf(5)`](https://man7.org/linux/man-pages/man5/limits.conf.5.html)にある

&nbsp;

#### <a id="s3-1-8"></a>3.1.8 5つの測定と測定経路

&nbsp;

「[1.3.3 測った4つの指標](#four-metrics)」の4つの指標は、外部入力への応答を2つの経路に分け、次の5つの測定で測りました。
表の`timerlat`は、カーネルの起床遅れの内訳を見るための補助の測定で、5つには数えていません。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-4"></a>表3-4　5つの測定</em>

| 指標 | プログラムと主な引数 | 記録するもの |
|---|---|---|
| カーネルの起床遅れ | `cyclictest -q -i 1000 -a -t -D 300 -h 10000 -p 80 -m` | 1msごとの起床遅れ。全CPUで8スレッド |
| `timerlat`による起床遅れの内訳 | `rtla timerlat hist -k -d 300s -P f:80` | タイマ割り込みとスレッドの遅れ。Ubuntuはカーネルに無いので測らない |
| ROS 2タイマの周期のずれ | `m2_node --period-us 1000 --duration-s 300 --mlockall` | コールバックの時刻を`CLOCK_MONOTONIC`のnsで約30万回 |
| ROS 2メッセージの遅れ | `perf_test -c rclcpp-single-threaded-executor -m Array1k -r 1000 --reliability RELIABLE`<br>送信は`-p 1 -s 0`、受信は`-p 0 -s 1`の2つのプロセス<br>`--mlockall`に当たる引数は渡していない | 別プロセスのpublisherからsubscriberまでの時間 |
| 外部入力への応答。OSだけ | `m5_direct --count 46000` | カーネルがピン38のエッジを記録した時刻から、ピン40を操作するまでの時間 |
| 外部入力への応答。ROS 2経由 | `m5_ros_in`と`m5_ros_out` | 同上。DDSを経由する |

![5つの測定をカーネルの遅れ、ROS 2、外部入力への応答に分け、外部入力への応答にはOSだけとROS 2経由の2つの経路がある](/img/robotics/ros/ros2-yocto-rt-diagram-measure-paths.png)
*<a id="fig-3-5"></a>図3-5　5つの測定と測る経路*

測定ごとの要点は次のとおりです。

| 測定 | 要点 |
|---|---|
| <span style="white-space: nowrap">ROS 2タイマのずれ</span> | コールバックの中でGPIOをHighにしてから時刻を記録し、GPIOをLowに戻す。<br>外部入力への応答と同じピン40を使うので、この2つは同時には動かさない |
| <span style="white-space: nowrap">ROS 2メッセージの遅れ</span> | DDSはFast DDSを既定の設定で使い、プロセス間で通信する |
| <span style="white-space: nowrap">外部入力への応答</span> | 値の始点はカーネルの記録した時刻`t_irq`、終点はピンを操作した時刻`t_out`。<br>ピンからカーネルの記録までの遅れは含まない |

&nbsp;

#### <a id="s3-1-9"></a>3.1.9 負荷と測定の時間と回数

&nbsp;

負荷は`stress-ng`でCPU、メモリ、I/Oにかけました。
コマンドは「[3.1.6 実行時の調整](#runtime-tuning)」の表にあります。

| 観点 | 決めたこと |
|---|---|
| <span style="white-space: nowrap">時間</span> | 1回300秒。<br>外部入力への応答も、Unoがパルスを出すのは300秒で、約2.7万発<br>ボードのプログラムは、余裕をみて420秒、ROS 2経由の`m5_ros_out`は450秒まで待つ<br>`--count 46000`は数える件数の上限 |
| <span style="white-space: nowrap">回数</span> | Yocto標準は3回、Yocto RTとUbuntuは2回 |
| <span style="white-space: nowrap">条件</span> | 負荷ありと負荷なしを、優先度ありと優先度なしのそれぞれで測った |
| <span style="white-space: nowrap">順番</span> | 1回の測定の組では、負荷なしと負荷ありの条件ごとに、起床遅れ、タイマのずれ、メッセージの遅れ、OSだけの応答、ROS 2経由の応答の順に測った |

&nbsp;

#### <a id="aggregation"></a>3.1.10 表の数値の集計のしかた

&nbsp;

表の数値は、次のように集計しました。

- **範囲**：
  回ごとの最大の最小〜最大。
  回数が少ないので、範囲は実際より狭く出る。
  回数はOSによって2回か3回なので、範囲の広さや重なりの違いには、回数の差も影響する
- **タイマの最初の周期**：
  ROS 2タイマの周期のずれの最大は、測定開始直後の最初の1周期を除いて出す。
  最初の周期は、1msより短い側に大きくずれることがある。
  タイマの開始直後の1回目のコールバックが遅れて呼ばれ、2回目との間隔が縮むためと推定している。
  43測定のうち14測定で、最大が最初の周期だった。
  14測定はどれも優先度ありで、内訳はYocto RTが12、Ubuntuが2。
  Yocto RTの12にはチューニングの測定を含む。
  Yocto標準では、最大はどの測定でも最初の周期以外だった
- **除いたときに変わる値**：
  「[1.2.2 結果の概要](#result-summary)」の表では、Yocto RT・優先度ありの2回目が425µsから110µsになり、それ以外の5つの値は変わらない。
- **メッセージの遅れの開始直後**：
  ROS 2メッセージの遅れは、開始直後の3秒分を`--ignore 3`で集計から外す。
  そのため、ROS 2経由の応答で見えたような初回の遅れは、この値に入らない
- **起床遅れのヒストグラムの範囲外**：
  `cyclictest`は10,000µsまでを数える。
  超えた件数（overflow）は、10,000µsとして平均とp99.9の計算に含める。
  そのため、平均は下限の値になる
- **ROS 2経由の応答の最大**：
  先頭の1件を含む値と、除いた値の両方を示す。
  最初の`publish()`の応答である先頭の1件を除いた値を、定常の値と呼ぶ。
  先頭の1件は「[3.4 考察](#34-考察)」で説明する
- **無線モジュールの再列挙**：
  無効にした無線モジュールで、USBの再列挙が約1,450秒ごとに起き、再列挙を調べた262測定のうち55測定に重なった。
  結果の表の値はそれを含めて集計し、範囲の端の値を決めているセルに「†」を付けた。
  詳しくは付録Bの「[B.3 無線モジュールの再列挙（USBのつなぎ直し）](#reenum)」にある

測定の値は、オシロスコープでの較正、パルス数の照合、数値の再計算で、測定とは別に確かめました。
ボードの値は、オシロスコープより平均で数µs短く出ました。
詳しくは付録Bの「[B.5 測定の外から確かめたこと](#external-check)」にあります。

&nbsp;

### 3.2 結果：3つのOSの比較

&nbsp;

Ubuntu、Yocto標準、Yocto RTを、チューニングを加えない状態で比べます。
単位は、特記が無いかぎりµsです。
範囲は、回ごとの最大の最小〜最大です。

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [3.2.1 優先度なしではどのOSもms単位](#s3-2-1) | 優先度を付けないときの最大 |
| [3.2.2 優先度ありではYocto RTの差が出る指標と出ない指標がある](#s3-2-2) | 優先度を付けたときの最大と、Yocto RTの差 |
| [3.2.3 1msを超えたずれの数](#over-1ms) | ずれが1msを超えた周期の数 |
| [3.2.4 負荷なしの結果](#s3-2-4) | 負荷をかけないときの最大 |
| [3.2.5 Ubuntuの最大とmadvise](#ubuntu-madvise) | 負荷の中身を変えた対照実験と、トレース |

| 観点 | 結果 |
|---|---|
| <span style="white-space: nowrap">判定</span> | 優先度を付けないと、どのOSもms単位。<br>優先度を付けると、Yoctoの2つはROS 2タイマのずれの最大が1msを下回った。<br>Ubuntuは2回とも2ms台で、別の起動の2回を含めると4回のうち3回が2ms台だった |
| <span style="white-space: nowrap">Yocto RTの差</span> | Yocto標準との差がはっきり出たのは、カーネルの起床遅れ、`timerlat`、ROS 2タイマのずれ。いずれもカーネルの内側に近い指標。<br>ROS 2メッセージの遅れとROS 2経由の応答では差が出なかった |
| <span style="white-space: nowrap">Ubuntuの最大</span> | カーネルの起床遅れの最大は、負荷の`stress-ng`が呼ぶmadviseが作っていた。トレースで確かめた |

#### <a id="s3-2-1"></a>3.2.1 優先度なしではどのOSもms単位

&nbsp;

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-5"></a>表3-5　優先度なし・負荷ありの最大</em>

| 負荷ありの最大（µs） | Ubuntu | Yocto標準 | Yocto RT |
|---|---|---|---|
| カーネルの起床遅れ | 43,741〜49,359 | 12,833〜18,464† | 14,190〜14,843 |
| ROS 2タイマの周期のずれ（最初の周期を除く） | 18,601〜19,415† | 6,471〜13,362 | 14,312〜14,581† |
| ROS 2メッセージの遅れ（開始直後を除く） | 9,997〜16,090 | 10,130〜15,470 | 16,510〜22,020† |

†：再列挙のあった測定が、範囲の端の値を決めているセル。除いた範囲は付録Bの「[B.4 再列挙のあった測定を除いた範囲](#b-reenum)」にあります。

- **Yocto RTとYocto標準**：
  ROS 2メッセージの遅れの最大とカーネルの起床遅れの平均は、Yocto RTのほうが大きい。
  起床遅れの平均は、Yocto標準が64.3〜65.7µs、Yocto RTが73.4〜75.1µs。
  どちらも、10,000µsを超えた分を10,000µsとして含めた下限の値
- **Ubuntu**：
  カーネルの起床遅れの最大は最も大きい。
  一方で平均は、ROS 2メッセージの遅れが119〜136µs、外部入力へのOSだけの応答が65.5〜66.8µsで、Yoctoの2つより小さい。
  平均が小さい理由は分かっていない

&nbsp;

#### <a id="s3-2-2"></a>3.2.2 優先度ありではYocto RTの差が出る指標と出ない指標がある

&nbsp;

- **条件**：
  SCHED_FIFOの優先度80と`mlockall`で動かし（`perf_test`は`mlockall`なし）、[3.1.6 実行時の調整](#runtime-tuning)の表と同じ`stress-ng`の負荷をかけた

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-6"></a>表3-6　優先度あり・負荷ありの最大</em>

| 負荷ありの最大（µs） | Ubuntu | Yocto標準 | Yocto RT |
|---|---|---|---|
| カーネルの起床遅れ | 9,356〜9,536† | 273〜622 | 42〜54 |
| `timerlat`の割り込みまでの最大 | 測らない | 246〜474 | 19〜33 |
| `timerlat`のスレッドが動き出すまでの最大 | 測らない | 267〜493 | 41〜45 |
| ROS 2タイマの周期のずれ（最初の周期を除く） | 2,125〜2,292 | 149〜162† | 99.3〜110 |
| ROS 2メッセージの遅れ（開始直後を除く） | 2,463〜2,644 | 372〜679† | 302〜403† |
| 外部入力への応答（OSだけ） | 284〜442† | 128〜386 | 80.5〜103 |
| 外部入力への応答（ROS 2経由、先頭の1件を除く） | 2,277〜2,608 | 553〜584 | 503〜589 |

†：再列挙のあった測定が、範囲の端の値を決めているセル。除いた範囲は付録Bの「[B.4 再列挙のあった測定を除いた範囲](#b-reenum)」にあります。
ROS 2経由の応答の行は先頭の1件を除いた値を、`timerlat`の行は値そのものを再列挙と照らしていないので、印を付けていません。
`timerlat`は、Ubuntuのカーネルに`CONFIG_TIMERLAT_TRACER`が無いので測っていません。
カーネルの起床遅れはA55を含む全8CPUの最大で、`timerlat`はCPU0を除くCPU1〜7の最大です。ほかの行は、A76のCPU4・5で測った値です。

- **Yocto標準とYocto RTで差が出る指標**：
  カーネルの起床遅れ、`timerlat`、ROS 2タイマのずれは、Yocto RTの最大の範囲がYocto標準より小さい側にあって重ならない
- **Yocto標準とYocto RTで差が出ない指標**：
  ROS 2メッセージの遅れの最大と、ROS 2経由の応答の先頭を除く最大は、Yocto標準とYocto RTで範囲が重なる
- **言えないこと**：
  「PREEMPT_RTにするとROS 2の遅れ全般が小さくなる」とは言えない
- **比較の条件**：
  「[3.1 測定の条件と方法](#31-測定の条件と方法)」の条件表のとおり、Yocto標準とYocto RTは別の起動、別の時間帯に測った。
  起動や時間帯による違いと、カーネルの違いは分けていない
- **平均**：
  優先度を付けると、Yocto標準の負荷ありの起床遅れの平均は、[3.2.1 優先度なしではどのOSもms単位](#s3-2-1)の値から7.5〜7.7µsに下がった。
  変わらなかったのは、優先度ありのYocto標準とYocto RTの間だけで、Yocto RTは7.6〜7.9µsだった

&nbsp;

#### <a id="over-1ms"></a>3.2.3 1msを超えたずれの数

&nbsp;

最大からは分からない回数を見るため、ROS 2タイマの周期のずれが100µsと1msを超えた周期を数えました。
対象は、最初の周期を除いた各回の約30万周期です。
p99も、各回の生データから計算しました。
最大は「[1.2.2 結果の概要](#result-summary)」の表にあります。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-7"></a>表3-7　優先度あり・負荷ありで、ずれが100µsと1msを超えた周期の数</em>

| OS | p99（µs） | 100µs超の周期の数 | 1ms超の周期の数 |
|---|---|---|---|
| Ubuntu | 47.7〜48.9 | 601〜609 | 2〜3 |
| Yocto標準 | 11.8〜13.6 | 8〜24 | 0 |
| Yocto RT | 8.0〜14.1 | 0〜2 | 0 |

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-8"></a>表3-8　優先度なし・負荷ありで、ずれが100µsと1msを超えた周期の数</em>

| OS | p99（µs） | 100µs超の周期の数 | 1ms超の周期の数 |
|---|---|---|---|
| Ubuntu | 104〜110 | 3,254〜3,508 | 167〜230 |
| Yocto標準 | 72〜2,993 | 715〜6,762 | 186〜3,673 |
| Yocto RT | 2,572〜2,999 | 9,867〜10,639 | 4,774〜5,012 |

この表は再列挙のあった測定を含みますが、「†」は付けていません。
除いた範囲は、最大についてだけ付録Bの「[B.4 再列挙のあった測定を除いた範囲](#b-reenum)」にあります。

| 条件 | 結果 |
|---|---|
| <span style="white-space: nowrap">優先度あり</span> | Yocto標準とYocto RTでは、1msを超えたずれは1回もなかった。<br>Ubuntuでは、5分間の1回の測定ごとに、ずれが1msを超えた周期が2〜3周期あった。<br>1回の遅れと、その直後の短い周期を合わせて数えている可能性がある |
| <span style="white-space: nowrap">優先度なしのYocto RT</span> | ずれが1msを超えた周期は、全体の約1.6%だった |
| <span style="white-space: nowrap">優先度なしのUbuntu</span> | 1ms超の周期の数とp99が、回ごとにそろって小さく出た。<br>Yocto RTより少なく、Yocto標準とは範囲の下側が重なる。<br>カーネルの版、スケジューラ、負荷の強さが違うため、理由は分けられていない |
| <span style="white-space: nowrap">そのほかの分布の指標</span> | p99.9などの指標も、各回の`summary.json`に残っている。<br>p99.9は`dev_abs_p99.9_ns` |

&nbsp;

#### <a id="s3-2-4"></a>3.2.4 負荷なしの結果

&nbsp;

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-9"></a>表3-9　負荷なし・優先度ありの最大</em>

| 負荷なし・優先度ありの最大（µs） | Ubuntu | Yocto標準 | Yocto RT |
|---|---|---|---|
| カーネルの起床遅れ | 651〜716 | 181〜10,432 | 2,105〜5,925 |
| ROS 2タイマの周期のずれ（最初の周期を除く） | 209〜219† | 96.4〜3,040† | 93.5〜95.8† |
| ROS 2メッセージの遅れ（開始直後を除く） | 378〜409 | 231〜370† | 176〜221 |
| 外部入力への応答（OSだけ） | 158〜241† | 55.1〜87.8† | 50.8〜72.6 |

Yocto RTのOSだけの応答の1回目は、Unoのパルスより137件少ないイベントで集計しています。
詳しくは「[B.5 測定の外から確かめたこと](#external-check)」にあります。

†：再列挙のあった測定が、範囲の端の値を決めているセル。除いた範囲は付録Bの「[B.4 再列挙のあった測定を除いた範囲](#b-reenum)」にあります。

- **Yocto標準のタイマのずれの3,040µs**：
  再列挙が起きた1回の値。除くと96.4〜153µs
- **タイマのずれの最大**：
  UbuntuがYocto RTの約2.2倍
- **Yocto RTの起床遅れの外れ値**：
  ms単位の値は、負荷なしのときに、隔離していないCPUで出る外れ値。
  fair serverを0にすると消える。これは「[3.3 結果：Yocto RTのチューニング](#33-結果：yocto-rtのチューニング)」で示す
- **Yocto標準の起床遅れの外れ値**：
  10,432µsの外れ値が出た。
  Yocto RTの外れ値と同じ仕組みかは分けていない
- **Ubuntuの起床遅れ**：
  Yoctoに出るms単位の外れ値は、2回の測定では出なかった

&nbsp;

#### <a id="ubuntu-madvise"></a>3.2.5 Ubuntuの最大とmadvise

&nbsp;

優先度ありでも、Ubuntuの最大はYoctoより1桁から2桁大きい値でした。
カーネルの起床遅れの最大は、UbuntuがYocto標準の15〜35倍です。

- **起床遅れで確かめたこと**：
  この差の主因は、負荷の`stress-ng --vm`が[繰り返し呼ぶ](https://raw.githubusercontent.com/ColinIanKing/stress-ng/V0.17.06/stress-vm.c)madvise。トレースで確かめた
- **トレースで見えたこと**：
  優先度80の`cyclictest`は時刻どおりに起きていた。
  負荷の`stress-ng-vm`は優先度なしのプロセスで、madviseの処理に9ms前後とどまり、CPUを返していなかった。
  この遅れは、A55のCPU0〜3で起きていた
- **推定した理由**：
  UbuntuのカーネルはPREEMPT_VOLUNTARYで、madviseの処理の途中で`cyclictest`に切り替えなかったと考えている。
  mainlineの6.1系では、[`mm/madvise.c`](https://raw.githubusercontent.com/gregkh/linux/linux-6.1.y/mm/madvise.c)の`swapin_walk_pmd_entry`と[`mm/pagewalk.c`](https://raw.githubusercontent.com/gregkh/linux/linux-6.1.y/mm/pagewalk.c)に、切り替える点となる`cond_resched`が無いことを確認した。
  ROCK 5C用のBSPの6.1のソースは見ていない

madviseの影響は、同じ起動の中で、基準、`--no-madvise`、`--vm`なしの3つの負荷を交互に測る対照実験で確かめました。
対照実験の基準の値は、上の比較の表とは別の起動の値です。

- **カーネルの起床遅れ**：
  最大は、基準が9,291〜10,462µs、`--no-madvise`で842〜895µs、`--vm`なしで394〜417µs。
  `--vm`なしの値はYocto標準と範囲が重なる。ただし、Yocto標準は`--vm`ありの負荷で測った値なので、OSの比較にはならない。
  Yocto RTとは、madviseを止めても16〜21倍の差が残る
- **ROS 2メッセージの遅れ**：
  最大は、`--no-madvise`にすると2,403〜2,777µsから498〜701µsに下がった。
  主因をmadviseとするのは、止めたときに下がったことに基づく推定。
  `perf_test`は`mlockall`なしで動かしたので、自身のページフォルトが入った可能性も分けていない
- **ROS 2経由の応答**：
  先頭の1件を含む最大は、1,625〜2,493µsから1,026〜1,169µsに下がった。
  先頭の1件を除いても1,016〜1,169µsで、約1msが残る。残りの原因は分けていない
- **ROS 2タイマのずれ**：
  止めた2回は396µsと397µs。
  基準の4回は、同じ起動で交互に測った255µsと2,366µsと、「[1.2.2 結果の概要](#result-summary)」の表の別の起動の2回
- **タイマのずれについて言えないこと**：
  止めた2回は基準の1回（255µs）より大きいので、madviseを止めて下がったとは言えない。
  基準の4回のうち3回は2ms台なので、madviseが大きな値を作った回がある、とまでは推定している。
  起床遅れのトレースが遅れを捉えたのはCPU0〜3だけで、タイマのずれを測ったA76のCPU4の遅れはトレースに残っていない
- **Yocto側**：
  Yoctoは、madviseを止めない同じ負荷でだけ測った

![Ubuntuでは、負荷のmadviseを止めるとカーネルの起床遅れの最大が約9〜10msから1ms未満に下がった](/img/robotics/ros/ros2-yocto-rt-fig-ubuntu-madvise.png)
*<a id="fig-3-6"></a>図3-6　Ubuntu・優先度あり・負荷ありのカーネルの起床遅れの最大。基準、`--no-madvise`、`--vm`なしを、同じ起動で交互に2回ずつ測った。結果の概要の表のUbuntuとは別の起動*

&nbsp;

### 3.3 結果：Yocto RTのチューニング

&nbsp;

優先度ありのYocto RTに4つの手を1つずつ加え、差を見ました。
負荷ありのカーネルの起床遅れの最大と、ROS 2経由の応答の先頭を除く最大を下げたのはCPUの隔離だけで、ほかの3つの手は別の指標に影響しました。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-10"></a>表3-10　チューニングの4つの手と影響した指標</em>

| 手 | 下がった指標 | 下がらなかった、または判断できない指標 |
|---|---|---|
| CPUの隔離 | 起床遅れの最大、ROS 2経由の応答の先頭を除く最大 | ROS 2タイマのずれ |
| fair serverを0にする | 負荷なしの起床遅れの外れ値 | 負荷ありの値は判断できない |
| `MALLOC_ARENA_MAX=1` | ROS 2経由の応答の先頭の1件 | ROS 2経由の応答の先頭を除く最大 |
| 深いアイドルの抑止 | 負荷ありのOSだけの応答とROS 2メッセージの遅れの平均 | 起床遅れ、タイマのずれ、`timerlat`は判断できない |

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [3.3.1 CPUの隔離](#isolation) | CPU6・7を隔離したときの比較 |
| [3.3.2 隔離以外の3つの手](#other-tuning) | fair server、`MALLOC_ARENA_MAX=1`、深いアイドルの抑止 |

&nbsp;

#### <a id="isolation"></a>3.3.1 CPUの隔離

&nbsp;

CPU6・7を`isolcpus`と`irqaffinity`で隔離し、負荷は`taskset -c 0-5`でCPU0〜5に寄せます。
測定するプログラムはCPU6・7に置きます。
起動引数はイメージに入れず、ボード上の`/boot/extlinux/extlinux.conf`を書き換えて追加しました。
手順は付録Bの「[B.2 隔離の起動引数の書き換え](#b-isolation)」にあります。

隔離の効果を負荷の置き換えと分けて見るため、次の3つの構成を比べました。
3つとも優先度ありのYocto RTで、測定するプログラムをCPU6・7に置きます。
「CPU6・7に置く」は、負荷を全CPUにかけたままの構成です。
「負荷を寄せる」は、負荷をCPU0〜5に寄せた構成です。
「隔離」は、それに`isolcpus`と`irqaffinity`を加えた構成です。

![負荷をCPU0〜5に寄せた構成と、さらにisolcpusとirqaffinityを加えた構成を、測定をCPU6・7に置いた構成と比べた](/img/robotics/ros/ros2-yocto-rt-diagram-isolation-configs.png)
*<a id="fig-3-7"></a>図3-7　隔離の比較に使った3つの構成*

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-11"></a>表3-11　隔離の比較（負荷あり）</em>

| 負荷ありの値（µs） | CPU6・7に置く | 負荷を寄せる | 隔離 |
|---|---|---|---|
| カーネルの起床遅れの最大 | 23〜24 | 20〜22 | 5 |
| カーネルの起床遅れの平均 | 5.20〜5.38 | 2.75〜2.77 | 2.49〜2.57 |
| `timerlat`のスレッドの最大 | 19〜32 | 23〜28 | 5〜11 |
| OSだけの応答の平均 | 31.7〜36.0 | 15.6〜16.6 | 15.1〜16.1 |
| ROS 2経由の応答の先頭を除く最大 | 483.9〜518.0 | 389.7〜405.4 | 244.4〜273.0 |

![CPU6・7のカーネルの起床遅れの最大は隔離で5µsに下がり、ROS 2経由の応答の先頭を除く最大は負荷の置き換えと隔離の両方で下がった](/img/robotics/ros/ros2-yocto-rt-fig-isolation.png)
*<a id="fig-3-8"></a>図3-8　CPUの隔離の比較（負荷あり、測定はCPU6・7）。「CPU6・7に置く」は負荷を全CPUに置いた構成、「負荷を寄せる」は負荷をCPU0〜5に置いた構成、「隔離」はそれに隔離を加えた構成。(a)カーネルの起床遅れの最大、(b)ROS 2経由の応答の先頭の1件を除く最大*

- **起床遅れの最大**：
  最大とp99.9の改善は、おもに隔離の寄与。
  平均とp99の改善は、おもに負荷をCPU0〜5に寄せた置き換えの寄与
- **置き換えに含まれるもの**：
  負荷を寄せると、CPU使用率は90.8〜92.8%から67〜75%に、最高温度は71.2〜73.9°Cから61.0〜66.5°Cに下がった。
  置き換えの差には、この低下も入っている
- **3.2の値との関係**：
  [3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)の優先度ありのYocto RTの42〜54µsは、A55を含む8CPUの値。
  隔離した構成の5µsはCPU6・7だけの値なので、直接は比べない
- **OSだけの応答のCPUによる差**：
  測定するCPUで値が違い、CPU6はCPU4より平均で3.8µs、最大で31µs大きかった
- **ROS 2タイマのずれ**：
  隔離しても小さくならなかった。
  最初の周期を除く最大は、隔離した構成のCPU6で142〜166µs、隔離していない優先度ありのYocto RTのCPU4で99.3〜110µs。
  2つは起動も測定するCPUも違うので、隔離で悪くなったとは言えない。
  タイマのずれが起床遅れと別の理由で決まると考える根拠は[3.4 考察](#34-考察)に書く

&nbsp;

#### <a id="other-tuning"></a>3.3.2 隔離以外の3つの手

&nbsp;

fair serverと`MALLOC_ARENA_MAX=1`の基準は、優先度ありのYocto RTです。
深いアイドルの抑止の基準は、隔離した構成で深いアイドルを有効にし、負荷をかけたときの値です。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-12"></a>表3-12　隔離以外の3つの手</em>

| 手 | 設定 | 効果（回ごとの範囲） | 注意 |
|---|---|---|---|
| fair serverを0にする | 全CPUの`fair_server/cpu*/runtime`を50000000から0にする。測定の前に書き、後で戻す | 負荷なしの起床遅れの最大が2,105〜5,925µsから30〜33µsに下がる | 負荷ありの効果は判断できない。<br>優先度なしのタスクが動けなくなるおそれがあり、RTスロットリングの設定と合わせて確かめる |
| `MALLOC_ARENA_MAX=1` | `m5_ros_in`と`m5_ros_out`の環境変数に設定する | ROS 2経由の応答の先頭の1件が1,268〜2,105µsから207〜299µsに下がる | 先頭を除く最大は、基準の503〜589µsと同水準の540〜558µs |
| 深いアイドルの抑止 | `/dev/cpu_dma_latency`に0を書き、プロセスが開いたまま保持する | 負荷ありのOSだけの応答の平均が93.6〜93.9µsから14.4〜16.0µsに、ROS 2メッセージの遅れの平均が103.6〜103.9µsから52.3〜53.7µsに下がる。sysfsで深いアイドルを無効にしたときと同水準 | 平均だけに影響する。<br>起床遅れ、タイマのずれ、`timerlat`への影響は判断できない |

fair serverを0にしたときの負荷ありの起床遅れの最大は57〜65µsで、基準の42〜54µsの範囲の外でした。
ただし起動と時間帯が別なので、負荷ありでの効果は判断できません。
外れ値が消える仕組みは推定で、カーネル6.18のdefer型の設計とは整合しない部分があります。
defer型は、優先度なしのタスクが一定の時間待たされてから、はじめてfair serverが動く作りです。

&nbsp;

### 3.4 考察

&nbsp;

差の理由の多くはトレースの観察からの推定で、推定の部分はそう書きます。

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [3.4.1 RTカーネルの効果はCPUを使う時間で決まる指標には出ない](#s3-4-1) | Yocto RTの効果が指標で違った理由 |
| [3.4.2 隔離でROS 2タイマのずれが下がらない理由](#s3-4-2) | タイマのずれと起床遅れの測る範囲の違い |
| [3.4.3 先頭の1件と負荷なしの外れ値](#s3-4-3) | 先頭の1件と、負荷なしの外れ値の理由 |

&nbsp;

#### <a id="s3-4-1"></a>3.4.1 RTカーネルの効果はCPUを使う時間で決まる指標には出ない

&nbsp;

ROS 2経由の応答の定常の遅れは、優先度やCPUの配置ではなく、ROS 2の処理そのもののCPU時間で決まっていると考えられます。
トレースで見ると、起こされてから実行されるまでの待ち時間は小さく、CPUを使う時間が大半でした。

定常の遅れは、平均で約200µsです。
トレースで区間ごとに分けると、次のとおりです。
区間は時間の順に並び、重なりません。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-13"></a>表3-13　ROS 2経由の応答の定常の遅れの内訳</em>

| 区間 | 中央値 |
|---|---|
| 割り込みから`m5_ros_in`が走るまで | 16µs |
| `m5_ros_in`の`publish` | 72µs |
| 共有メモリのスレッドが起こされて走るまで | 3µs |
| 共有メモリのスレッドの処理 | 49µs |
| `m5_ros_out`が起こされて走るまで | 13µs |
| `m5_ros_out`のコールバックから出力まで | 59µs |

中央値は、30秒のトレースの2,349件から区間ごとに取った値です。
合計は約210µsで、平均の約200µsとは一致しません。

![ROS 2経由の応答の定常の遅れのうち、起こされてから走るまでの待ちは計32µsで、残りの計180µsはCPUを使って処理する時間](/img/robotics/ros/ros2-yocto-rt-ros-response-breakdown.png)
*<a id="fig-3-9"></a>図3-9　ROS 2経由の応答の定常の遅れの内訳（[表3-13](#tbl-3-13)の区間を時間の順に並べた帯）。薄い色は起こされてから走るまで（左から、割り込みから`m5_ros_in`が走るまで、共有メモリのスレッドが走るまで、`m5_ros_out`が走るまで）、濃い色はCPUを使って処理する時間。値は区間ごとの中央値で、合計は平均とは一致しない*

この判断は、次の2つの切り分けにもとづきます。

- **割り込みスレッドの優先度**：
  優先度を90に上げても、ROS 2経由の応答は変わらなかった
- **DDSの転送**：
  転送はもともと共有メモリで、共有メモリだけに絞っても変わらなかった

CPU時間で決まる値は、周波数を変えるとほぼ比例して変わると見込まれます。
測定では、A76の周波数を1.416GHzに固定し、周波数は変えていません。

&nbsp;

#### <a id="s3-4-2"></a>3.4.2 隔離でROS 2タイマのずれが下がらない理由

&nbsp;

この測定の構成は、プロセスの全スレッドに同じ優先度を付け、1つのCPUに置いたものです。
この構成では、`cyclictest`の最大は隔離で下がりましたが、ROS 2タイマのずれの最大は下がりませんでした。
この違いは、測っている範囲の違いによると考えられます。

- **`cyclictest`（カーネルの起床遅れ）**：
  タイマで起こしたスレッドが動き出すまでの遅れだけを測る
- **`m2_node`（ROS 2タイマのずれ）**：
  ROS 2のタイマとエグゼキュータの処理を経て、コールバックが呼ばれた時刻の間隔を測る。
  コールバックではGPIOをHighにするシステムコールを呼んでから時刻を記録するので、その時間もずれに入る

タイマのずれには、起床遅れに加えて、次の候補が入ると推定しています。

- **ROS 2の処理とGPIOのシステムコール**：
  時間のばらつきが、そのままずれに入る
- **同じ優先度のスレッド**：
  [3.1 測定の条件と方法](#31-測定の条件と方法)で書いたとおり、`m2_node`の15スレッドは、すべて同じ優先度で1つのCPUに同居している。
  隔離しても、これらのスレッドは同じCPUに残る

隔離で下がるのは、このうちカーネルの起床遅れの部分だけと推定しています。
どの要素がどれだけを占めるかを分けるには、次の測定が考えられます。

1. GPIOの操作を外したときのタイマのずれ
2. ROS 2を使わず、`clock_nanosleep`で同じ周期を刻むプログラム
3. 隔離はせず、負荷だけを寄せた構成でのタイマのずれ
4. DDSのスレッドだけ優先度を下げたときのタイマのずれ
5. `sched_switch`のトレース

&nbsp;

#### <a id="s3-4-3"></a>3.4.3 先頭の1件と負荷なしの外れ値

&nbsp;

どちらも、定常の値とは別の原因で出た、桁の違う値です。

- **ROS 2経由の応答の先頭の1件**：
  Yocto RT・優先度ありでの最大1.1〜2.1msは、隔離なしと隔離ありの構成の全12回で、先頭の1件の値だった。
  先頭を除くと、隔離なしの最大は503〜589µsで、Yocto標準の553〜584µsと同水準
- **先頭の1件が遅い理由**：
  `publish()`の中で、glibcがスレッド専用のメモリ領域（アリーナ）を新しく作ったためと推定している。
  このとき`mlockall`で、その領域の2MiB、513ページを確保してゼロで埋める。
  トレースでは、この処理に当たる約1.0msを、`m5_ros_in`のスレッド自身がCPUで使っていた。
  DDSやループバックが原因という説明は、トレースでは支持されなかった
- **`MALLOC_ARENA_MAX=1`の影響**：
  トレースを取った1回ずつの対照では、先頭の1件が1,279µsから311µsになった
- **負荷なしの外れ値**：
  隔離していないCPUで負荷なしのときに出るms単位の外れ値は、トレースで見ると、優先度80のスレッドが動ける状態なのに走らなかったものだった。
  その間は、SCHED_OTHERの`systemd`本体またはその子プロセスが動いていた。
  割り込みの遅れは3〜6µsで、割り込みとカーネルのロックは原因ではなかった
- **fair serverとの関係**：
  420秒のトレースで、fair serverが有効なときは15件、最大10.9msあった遅れが、無効にすると0件、最大32µsになった。
  この10.9msは、`cyclictest`の300秒の測定とは別の観察の値。
  この結果は、fair serverがSCHED_OTHERのタスクにCPUを与えていると考えると整合する。
  ただし仕組みの説明は推定で、トレースポイントによる直接の証拠は無い

&nbsp;
### 3.5 OSの選び方

&nbsp;

測定の結果と構築・保守の手間から、遅れの許容値ごとの選び方を示します。
どの構成でも、最初の手は優先度を付けることです。
優先度なしでは、どの構成もms単位でした。

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [3.5.1 遅れの許容値から選ぶ](#s3-5-1) | 許容値ごとに選べる構成の表 |
| [3.5.2 構築と保守の違い](#s3-5-2) | 構築、更新、保守の手間と、イメージの大きさ、起動時間の比較 |
| [3.5.3 Ubuntuで足りないときの次の手](#s3-5-3) | Ubuntuのまま試せる手の順番 |

&nbsp;

#### <a id="s3-5-1"></a>3.5.1 遅れの許容値から選ぶ

&nbsp;

ROCK 5Cに`stress-ng`の負荷をかけたときの、遅れの許容値ごとに選べる構成です。
負荷は[3.1.6 実行時の調整](#runtime-tuning)の表と同じです。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-14"></a>表3-14　遅れの許容値ごとに選べる構成</em>

| 遅れの許容値（負荷あり） | 選べる構成 | この測定の値 | 注意 |
|---|---|---|---|
| 数ms〜10ms（起床遅れ） | Ubuntu | 起床遅れの最大が9,356〜9,536µs。タイマのずれの最大は2ms台の回がある | 負荷の中身で判定が変わる |
| 1ms未満（起床遅れ、タイマのずれ） | Yocto標準 | 起床遅れの最大が273〜622µs。最初の周期を除くタイマのずれの最大が149〜162µs | メッセージの遅れとROS 2経由の応答は、1msに収まるが100µsを超える |
| ROS 2メッセージの遅れを500µs未満まで | Yocto RT | メッセージの遅れの最大が302〜403µs | 標準とRTの範囲は重なり、回数を増やすとRTも500µsを超えうる |
| OSだけの外部入力への応答を500µs未満まで | Yocto標準 | OSだけの応答の最大が128〜386µs | Yocto RTは80.5〜103µsで余裕が大きいが、測るCPUで変わる。<br>Ubuntuは284〜442µsで余裕が小さい |
| 100µs前後（起床遅れ、タイマのずれ） | Yocto RT | 起床遅れの最大が42〜54µs。最初の周期を除くタイマのずれの最大が99.3〜110µs | 100µsちょうどは満たさない。<br>15スレッドを1つのCPUに同居させた値 |
| ROS 2経由の応答を、先頭の1件を含めて1ms未満まで | Yocto RTに`MALLOC_ARENA_MAX=1` | 先頭の1件が207〜299µs、先頭を除く最大は540〜558µs | 隔離なしの構成での値。隔離との組み合わせは測っていない |
| ROS 2経由の応答を300µs未満まで | Yocto RT、CPUの隔離 | 隔離した構成の、先頭を除く最大が244〜273µs | 先頭の1件は1.1〜2.1ms。<br>`MALLOC_ARENA_MAX=1`との併用は測っていない |
| 10µs前後（起床遅れ、`timerlat`） | Yocto RTとCPUの隔離 | CPU6・7で、起床遅れの最大が5µs、`timerlat`のスレッドの最大が5〜11µs | CPU2個を制御専用に空けることが前提。<br>タイマのずれは下がらない |
| sysfsで深いアイドルを無効にせずに、応答の平均を戻したい | Yocto RT、CPUの隔離に、深いアイドルの抑止を加えた構成 | OSだけの応答の平均が93.6〜93.9µsから14.4〜16.0µsに下がった | この行だけ平均の値。<br>抑止はプロセスが開いている間だけ働く。電力は測っていない |

表の値の前提は次のとおりです。

| 前提 | 表の値の条件 |
|---|---|
| <span style="white-space: nowrap">負荷の強さ</span> | 負荷の強さはOSで違い、[3.1.5 3つのOSで同じ条件と違う条件](#conditions)の条件表にある |
| <span style="white-space: nowrap">周波数と冷却</span> | どの値も、周波数を固定し、サーマルスロットリングが起きない条件の値。<br>熱やガバナで周波数が動く環境では、最大がこれより大きくなることがある |
| <span style="white-space: nowrap">深いアイドル</span> | 最終行を除き、深いアイドルを無効にした値。<br>有効なままでは、とくにOSだけの応答が大きくなることがある |
| <span style="white-space: nowrap">測ったCPU</span> | タイマのずれ、メッセージの遅れ、外部入力への応答はA76だけの値で、通常はCPU4・5、隔離した構成はCPU6・7。<br>起床遅れは全8CPUに1スレッドずつ置いた最大で、A55の値を含む |
| <span style="white-space: nowrap">メッセージの遅れ</span> | 1KBのメッセージを、Fast DDSの既定の設定で別プロセスへ毎秒1,000回送った値。<br>DDSの実装や設定、送信のレート、送る側の数で変わる。開始直後の3秒は集計から除いた |
| <span style="white-space: nowrap">回数で選ぶ場合</span> | 1msを超える周期を何回まで許せるかは、「[3.2.3 1msを超えたずれの数](#over-1ms)」にまとめている |
| <span style="white-space: nowrap">負荷が止まる使い方</span> | Yocto RTは負荷なしでms単位の外れ値が出た。<br>詳しくは「[3.3.2 隔離以外の3つの手](#other-tuning)」 |

&nbsp;

#### <a id="s3-5-2"></a>3.5.2 構築と保守の違い

&nbsp;

性能のほかに、構築と保守の手間、イメージの大きさ、起動時間が違います。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-15"></a>表3-15　構築と保守の比較</em>

| 軸 | Ubuntu | Yocto |
|---|---|---|
| 構築 | イメージを書き込み、aptでROS 2と測定ツールを入れる。`libgpiod`のv2はソースからビルドした | 初回のビルドに数時間、ディスクに数十GBが要る。<br>値は[表2-1](#tbl-2-1)と[表A-1](#tbl-a-1) |
| 更新 | aptで更新できる | レイヤーのコミットを固定しているので、更新はビルドし直して追従する |
| セキュリティ更新 | パッケージの更新はaptで出るが、ubuntu-rockchipがアーカイブされたため、BSPの6.1カーネルの更新は出ない | 取り込むかどうかは自分で判断する。頻度とサポート期間は記録していない |
| カーネルの保守 | ubuntu-rockchipがアーカイブされたので、製品ではカーネルを自分で保守することになる | レイヤーのコミットを上げ、`linux-yocto`の更新をビルドし直して取り込む |
| ROS 2のパッケージ | ROS 2のTier 1のOSで、aptの.debを使う | Tier 1のUbuntuと、コンパイラやPythonの版が違う。この記事では`performance-test`がGCC 15でエラーになり、レシピに1行追加した。自作のノードは、レシピを書いてイメージに入れる |
| 人の時間 | 記録していない | 記録していない。ビルドの待ち時間は構築の行 |
| RTカーネル | ROCK 5C向けのUbuntuで、PREEMPT_RTを配るものは見つからなかった | 設定フラグメント1つで切り替えられる |
| 中身の大きさ | 実行中のサービス20、メモリ使用202MB、rootfsの使用3,501,128KiB | サービス12〜13、メモリ使用139MB、rootfsの使用400,740KiB |
| 起動時間 | 10.878秒（2回目以降） | 63.792秒（カードを差し替えた後の初回。2回目以降は測っていない） |

パッケージ数、rootfsの大きさ、起動時間は、同じ条件で比べた値ではありません。

| 項目 | 比べるときの注意 |
|---|---|
| <span style="white-space: nowrap">パッケージ数</span> | Ubuntuは`dpkg -l`で1,107、Yoctoはmanifestの行数で1,514。<br>Yoctoはカーネルモジュールを1つずつ数え、Ubuntuは1つのパッケージにまとめるので、Yoctoのほうが多いとは言えない |
| <span style="white-space: nowrap">rootfs</span> | Ubuntuは、`build-essential`、`gcc`、`cmake`、`ros-dev-tools`、`trace-cmd`、`snapd`などの開発ツールを含む |
| <span style="white-space: nowrap">起動時間</span> | Yoctoは`dmesg`に`CONFIG_KPROBES`による約44.2秒の空白を含み、Yocto一般の値ではない。<br>詳しくは「[A.3 ビルドと起動でつまずいた点と対処](#a-3)」 |

Yoctoで必要なものだけを組むから遅れが小さい、とは言えません。
比べたYoctoのイメージも、`stress-ng`や`trace-cmd`などの測定ツールを含みます。

&nbsp;

#### <a id="s3-5-3"></a>3.5.3 Ubuntuで足りないときの次の手

&nbsp;

ROCK 5CでUbuntuのまま遅れの許容値を満たせないときに試す手を、筆者が測定結果から考えた順に並べます。
順番は、手間と影響の範囲が小さい順です。
この測定では、1と2のあとのタイマのずれは2回とも396〜397µsに収まりましたが、ROS 2経由の応答には約1msが残りました。
許容値が1ms未満の処理が多い要件では、3か4を早めに検討することになると考えます。

試す前に、使っているUbuntuで同じ測り方をすると、この記事の値と比べられます。
カーネルのプリエンプションの方式は、`uname -v`にPREEMPTやPREEMPT_RTの文字が出るかで分かります。
`/boot/config-$(uname -r)`の`CONFIG_PREEMPT`の行でも確かめられます。
起床遅れは、付録Bの「[B.1 測定条件の全文](#b-commands)」にある`cyclictest`と負荷の`stress-ng`のコマンドで、同じ条件で測れます。

1. **優先度を付ける**：
   `chrt -f`と`mlockall`で、起床遅れの最大がms単位から1桁下がった。
   この記事ではプロセスの全スレッドを優先度80にした。
   実際のシステムでは、制御のコールバックなど優先度を付けるスレッドを絞り、DDSなどのスレッドとの上下を決める
2. **負荷側のメモリ処理を見直す**：
   [3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)では、`stress-ng`の`--vm`が呼ぶmadviseを止めると、起床遅れの最大が下がった。
   実際のアプリケーションも、カーネルの中に長くとどまる処理を呼ぶかを調べる。
   入口は`strace -c -f -p <PID>`で、システムコールごとの回数と時間を見る。
   この記事では、`trace-cmd`のカーネルのトレースで、負荷のプロセスがmadviseの処理に長くとどまっていたことを確かめた
3. **RTカーネルを入れる**：
   ubuntu-rockchipには、公式の手段が無い。
   Ubuntu ProのリアルタイムカーネルがROCK 5Cで起動するかは、確かめていない。
   BSPの6.1カーネルにPREEMPT_RTを自分で組み込む方法は、ベンダーのカーネルへのパッチの適用と保守が要るので、この記事の範囲外とした
4. **Yocto RTに移る**：
   この測定で約100µs級に収まったのは、Yocto RTに優先度を付けたときだけだった
5. **ハードウェアの構成から見直す**：
   遅れの上限を保証する必要がある制御は、MCUやFPGAへの切り出しも含めて検討する。
   主な構成は「[3.6.1 結論](#s3-6-1)」の最後にまとめている

&nbsp;

### 3.6 まとめと注意点

&nbsp;

この章の節は次のとおりです。

| 節 | 内容 |
|---|---|
| [3.6.1 結論](#s3-6-1) | 問いへの答えと、確かめたこと |
| [3.6.2 結果の前提と測っていないこと](#limitations) | 測っていないことと、値の使い方 |

&nbsp;

#### <a id="s3-6-1"></a>3.6.1 結論

&nbsp;

このボードのコミュニティ版のUbuntuは、メモリ処理を含む`stress-ng`の負荷をかけると、優先度を付けても1ms周期の制御の前提にはできませんでした。

- **対象**：
  ROCK 5Cに、[3.1.6 実行時の調整](#runtime-tuning)の表と同じ`stress-ng`の負荷をかけた。
  Ubuntuは、Rockchip BSPの6.1カーネルを使うubuntu-rockchip
- **優先度ありのROS 2タイマのずれの最大**：
  - Ubuntu：2回とも2ms台。別の起動の2回を含めると4回のうち3回で2ms台、1回は255µs
  - Yocto標準：約150µs
  - Yocto RT：99.3〜110µs
  - どのOSも、優先度を付けないとms単位
- **Ubuntuのmadvise**：
  - 確かめたこと：`stress-ng`のmadviseを止めると、カーネルの起床遅れの最大が約9〜10msから842〜895µsに下がった。トレースでも確かめた
  - ROS 2タイマのずれ：止めた2回は396µsと397µs
  - 言えないこと：止めない回にも255µsの回があるので、ROS 2タイマのずれがmadviseを止めて下がったとは言えない。判定は負荷の中身で変わりうる
- **Yocto RTのCPUの隔離**：
  - カーネルの起床遅れを5µsまで下げるには、隔離が必要だった。同じCPU6・7でも、隔離なしは23〜24µs
  - 下がらなかったもの：ROS 2タイマのずれは、隔離した構成のCPU6で142〜166µsで、隔離しない構成のCPU4より下がらなかった。
    2つは別の起動で測った
- **負荷なしの外れ値**：
  - Yocto RTでは、カーネルの起床遅れの最大が2,105〜5,925µsになる外れ値が出た。スケジューラのfair serverを0にすると消えた
  - Yocto標準でも、10,432µsの外れ値があった。RTの外れ値と同じ仕組みかは確かめていない
  - 注意：fair serverを0にする根拠は負荷なしの外れ値対策だけで、負荷ありでの効果は判断できていない。
    優先度なしのタスクが動けなくなるおそれがあるので、使う前にRTスロットリングの設定と合わせて確かめる必要がある
- **ROS 2タイマのずれの要件が約100µsの場合**：
  - 優先度を付け、PREEMPT_RTのカーネルを自分で用意する。この記事ではYoctoで組んだ
  - 注意：観測した最大は99.3〜110µsで、100µsを超えた回もある。100µsの上限を保証する値ではない。
    最初の周期を除いた最大で、含めると425µsの回があった。
    周期1msで測った値なので、周期が違うループにはそのまま使えない

この記事で比べたのは、Linuxが動くSoCの上の、OSとその設定だけです。
視点を広げると、遅れの上限を保証する必要がある制御では、OSを選ぶ前に、ハードウェアの構成から選ぶことが一般的には多いと考えます。
主な構成は次のとおりです。

| 構成 | 制御ループの置き方 |
|---|---|
| <span style="white-space: nowrap">MCU単体</span> | ベアメタルやリアルタイムOSで制御ループを回す。<br>ROS 2とは、[micro-ROS](https://micro.ros.org/)などでつなぐ |
| <span style="white-space: nowrap">SoCとMCUの組み合わせ</span> | Linuxの側でROS 2を動かし、制御ループだけをMCUに切り出す。<br>SoCの中にMCUのコアを持つ製品もある |
| <span style="white-space: nowrap">FPGA</span> | 制御ループや入出力の処理を、論理回路で組む |
| <span style="white-space: nowrap">SoC FPGA</span> | CPUとFPGAを1つのチップに載せ、Linuxで動かす処理と、論理回路で動かす処理を分ける |

どの構成でも、ROS 2の側とのつなぎ方と、そこで生じる遅れは別に見積もる必要があります。

測っていないことは、次の「[3.6.2 結果の前提と測っていないこと](#limitations)」にまとめました。

&nbsp;

#### <a id="limitations"></a>3.6.2 結果の前提と測っていないこと

&nbsp;

この測定で言えるのは、ROCK 5Cの1台で、OSの組み合わせと優先度の違いが遅れにどう出るかまでです。
結論を変えうる前提と、測っていないことは、次のとおりです。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-3-16"></a>表3-16　結果の前提と、測っていないこと</em>

| <span style="white-space: nowrap">項目</span> | 前提と条件 | 測っていないこと |
|---|---|---|
| <span style="white-space: nowrap">台数・回数</span> | ROCK 5Cの1台<br>各条件2〜3回<br>1回5分<br>OSごとに別の起動と時間帯 | 夜間の長時間の測定 |
| <span style="white-space: nowrap">温度</span> | ヒートシンクだけ<br>CPUの周波数を固定<br>最高温度60〜76°C | ― |
| <span style="white-space: nowrap">カーネル</span> | 標準とRTの差に、THPなどメモリの設定の差も入る<br>負荷なしの平均も、UbuntuとYoctoで1.3〜1.5倍違う | Ubuntuとの差の切り分け（カーネルの版、方式、`DEBUG_SPINLOCK`などの設定、配布物）<br>Yoctoでmadviseが最大を作らなかった理由<br>THPを無効にした標準 |
| <span style="white-space: nowrap">測定の範囲</span> | 負荷は`stress-ng`の1種類だけ | 制御スレッドだけを優先度ありにする構成<br>`perf_test`のメモリの固定<br>PCと直結したEthernetの受信が起こす割り込みの影響<br>DDSの比較と設定<br>電力、ほかのボード<br>割り込みスレッドの優先度とCPU<br>`nohz_full`、`rcu_nocbs`<br>Ubuntuの`timerlat` |
| <span style="white-space: nowrap">タイマのずれの測り方</span> | 隣り合う2回の間隔で測る<br>短くなった周期も数える<br>周期は1msだけ | 理想の時刻に対する遅れ<br>GPIOの操作を外した測定 |
| <span style="white-space: nowrap">周波数</span> | 遅れは周波数にほぼ比例するという見込み | 周波数を変えた測定 |
| <span style="white-space: nowrap">記録</span> | RTスロットリングは既定の950000<br>Ubuntuのメモリの周波数は負荷で変わる設定で、推移は記録していない<br>測定のスクリプトは、`rtla`のほかにトレーサを使わない | 測定中のDDRとGPUの周波数<br>`/proc/interrupts`の分布<br>スワップとzramの有無<br>測定中のトレーサの状態 |
| <span style="white-space: nowrap">外部入力</span> | ピンからカーネルの記録までの遅れは含まない<br>オシロスコープとの差は平均3〜7µs、補正なし | 較正は各セル1回だけ<br>割り込みが高頻度で続く条件 |
| <span style="white-space: nowrap">先頭の1件</span> | Yocto RTのROS 2経由の応答は、先頭の1件だけ桁が違う<br>起動直後の応答が要件なら、先頭を除いた値だけでは判断できない。<br>詳しくは「[3.4.3 先頭の1件と負荷なしの外れ値](#s3-4-3)」 | ― |
| <span style="white-space: nowrap">再列挙</span> | 約1,450秒ごとに起きた。詳しくは「[B.3](#reenum)」<br>表の範囲は再列挙を含む<br>除いた範囲は付録Bの「[B.4](#b-reenum)」<br>無線モジュールをつないだまま使うなら、表の値で判断する<br>除いた値は、OS自体の参考値 | ― |
| <span style="white-space: nowrap">準備編</span> | 差し替える箇所は[付録A](#付録a：準備編のパラメータ) | 別のSoCやボードへ移す手順 |
| <span style="white-space: nowrap">値の使い方</span> | 負荷や設定で大きく変わる<br>運転時間を延ばせば、さらに大きい最大が出うる<br>標本数はタイマのずれが約30万周期、外部入力が約2.7万パルス | メッセージの遅れと外部入力への応答のp99などの分布 |

&nbsp;

## 付録

&nbsp;

付録は、本文の値を確かめたり、同じものを作り直したりするときの参照用です。
[付録A](#付録a：準備編のパラメータ)に準備編のパラメータを、[付録B](#付録b：検証編の再現手順とデータ)に検証編の測定条件とデータを置きます。

&nbsp;

### 付録A：準備編のパラメータ

&nbsp;

付録Aは、準備編の本文に載せなかったパラメータの一覧です。
「[A.1 Yoctoのパラメータ](#a-1)」と「[A.2 Ubuntuのパラメータ](#a-2)」にパラメータを、「[A.3 ビルドと起動でつまずいた点と対処](#a-3)」につまずいた点をまとめます。

&nbsp;

#### <a id="a-1"></a>A.1 Yoctoのパラメータ

&nbsp;

Yoctoのイメージを同じ内容で作るための設定とパラメータです。
kasのymlと自作レイヤーのファイルは公開していないので、イメージを作るのに要る値をここに載せます。

| 節 | 内容 |
|---|---|
| [A.1.1 ビルドにかかった時間](#a-1-build-time) | 初回と作り直しのビルドの時間 |
| [A.1.2 ビルドホストのパッケージ](#a-1-2) | aptで入れたパッケージ |
| [A.1.3 レイヤーとコミット](#a-1-3) | 6つのリポジトリの40桁のコミットと、使うレイヤー |
| [A.1.4 ymlで変えたビルドの設定](#a-1-4) | ライセンスQA、`rm_work`、パッケージ形式 |
| [A.1.5 `performance-test`のbbappendとパッチ](#a-1-perftest) | ビルドの途中の`git clone`とGCC 15への対処 |
| [A.1.6 `rtla`のレシピ](#a-1-6) | 起床遅れの内訳を測る`rtla`の入れ方 |
| [A.1.7 `bench-common.cfg`の全文](#a-1-7) | 標準とRTに共通のカーネルの設定 |
| [A.1.8 標準とRTの`.config`の差（全34行）](#a-1-8) | `diff`の全文 |
| [A.1.9 測定イメージのパッケージの版](#a-1-9) | 測定に使ったイメージの主なパッケージの版 |
| [A.1.10 `.wic`の区画とハッシュ](#a-1-10) | 区画の一覧と、書き込むファイルのSHA-256 |
| [A.1.11 測定ノードとDDS](#a-1-11) | 測定ノードのビルドと、DDSの設定 |
| [A.1.12 起動時に出るメッセージのうち測定に関係しないもの](#a-1-12) | OP-TEE、GPUのファームウェアなどのメッセージ |
| [A.1.13 別のSoCへ移すときに差し替える箇所](#a-1-13) | ボードやSoCに依存する設定の一覧 |

&nbsp;

##### <a id="a-1-build-time"></a>A.1.1 ビルドにかかった時間

&nbsp;

時間は、どれも準備編の冒頭の表のPC（16スレッド）での値です。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-1"></a>表A-1　ビルドにかかった時間</em>

| ビルド | 対象 | 時間 | 条件 |
|---|---|---|---|
| 初回 | Yocto標準 | 約3時間47分 | sstateなしから成功まで（失敗2回と、その後の3回目を含む） |
| 初回の内訳 | Yocto標準 | 約2時間34分 | 上のうち、成功した回（3回目の試行）だけ。1・2回目の試行の成果物を再利用 |
| 初回（RT） | Yocto RT | 約31分 | 標準のsstateを再利用 |
| 作り直し | Yocto標準 | 約7分 | 測定ノードを追加 |
| 作り直し | Yocto RT | 約6分 | 測定ノードを追加 |

&nbsp;

##### <a id="a-1-2"></a>A.1.2 ビルドホストのパッケージ

ビルドに使ったPCのWSL2（Ubuntu 24.04）に、aptで入れたパッケージの、公式の一覧との差です。
入れたコマンドは、準備編の[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)の手順2と同じです。

Yocto Projectの文書「[Required Packages for the Build Host](https://docs.yoctoproject.org/ref-manual/system-requirements.html#required-packages-for-the-build-host)」のUbuntu・Debian向けの一覧と、そのコマンドの差は次のとおりです。

- **文書の一覧にあり、コマンドに無い**：`libcrypt-dev`
- **コマンドにあり、文書の一覧に無い**：`liblz4-tool`、`lz4`、`python3-venv`、`rsync`

`libcrypt-dev`を入れなくてもビルドは通りました。

&nbsp;

##### <a id="a-1-3"></a>A.1.3 レイヤーとコミット

`kas/rock5c-jazzy.yml`が固定している6つのリポジトリの、40桁のコミットです。
測定イメージのビルドログ（`build-rt-m5.log`のBuild Configuration）の値と一致しています。
ブランチとコミットを選んだ基準は、準備編の[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)で説明しました。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-2"></a>表A-2　レイヤーとコミット</em>

| リポジトリ | 取得元 | コミット（40桁） | 使うレイヤー |
|---|---|---|---|
| `openembedded-core` | `https://github.com/openembedded/openembedded-core.git` | `0f03c732a0a2d0506b41b1abe60b3f368b2300dc` | `meta` |
| `bitbake` | `https://github.com/openembedded/bitbake.git`（`2.18`） | `51fd94a67fa17650a9ff623492005972bbc7d26f` | （`bitbake`を`disabled`にして、BitBakeの本体だけ使う） |
| `meta-openembedded` | `https://github.com/openembedded/meta-openembedded.git` | `f28a144aa0a0ae05ca2ee91e1aef6aa05f6a12db` | `meta-oe`、`meta-python`、`meta-networking` |
| `meta-arm` | `https://git.yoctoproject.org/meta-arm` | `673e8d7c5dcd14de58092eb73e6ecc5eee5c1735` | `meta-arm`、`meta-arm-toolchain` |
| `meta-rockchip` | `https://git.yoctoproject.org/meta-rockchip` | `9d02575bfd9ca5e87c394f593f2bbdbdee914d4e` | レイヤーの指定なし（リポジトリのルートが1つのレイヤー） |
| `meta-ros` | `https://github.com/ros/meta-ros.git` | `3cf9bda282e09d1e19ac10861b2c66dbcb621054` | `meta-ros-common`、`meta-ros2`、`meta-ros2-jazzy` |

自作レイヤー`meta-ros2-rt-bench`は公開していません。
`layer.conf`の値は次のとおりです。

- **`BBFILE_PRIORITY`**：10
- **`LAYERSERIES_COMPAT`**：`wrynose`
- **`LAYERDEPENDS`**：`core rockchip ros2-jazzy-layer`

ビルド全体の指定は次のとおりです。

- **`MACHINE`**：`rock-5c`
- **`DISTRO`**：`ros2`（`DISTRO_VERSION = 2.jazzy.2026-10-05.3-0`）
- **`TUNE_FEATURES`**：`aarch64 cortexa76-cortexa55 crypto`
- **コンパイラ**：GCC 15.3.0
- **glibc**：2.43

&nbsp;

##### <a id="a-1-4"></a>A.1.4 ymlで変えたビルドの設定

`kas/rock5c-jazzy.yml`の`local_conf_header`のうち、本文で説明しなかった設定です。
`init`と`login`のほかに、次の2つがあります。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-3"></a>表A-3　ymlで変えたビルドの設定</em>

| 設定 | 値 | 働き |
|---|---|---|
| ライセンスQA | `ERROR_QA:remove = "license-exists"` | レシピの`LICENSE`に書いたライセンスの汎用の文書が見つからないときのエラーを止める |
| `rm_work` | `INHERIT += "rm_work"` | ビルドが終わったレシピの作業ディレクトリを消し、ディスクを節約する |

:::alert
ライセンスQAの設定は、ライセンスの不備をエラーで止めない設定です。
`license-exists`は`WARN_QA`にも入っていないので、この設定では、どのレシピが当てはまったかも表示されません。
どのレシピのためにこの設定が要ったかは、未確認です。
製品に流用するときは、この行を外してビルドし、エラーになったレシピのライセンスを確かめてから、そのレシピだけで対処する必要があります（`NO_GENERIC_LICENSE`など）。
:::

[表2-1](#tbl-2-1)のディスクの使用量は、`rm_work`を有効にした状態の値です。

パッケージ形式は`ipk`です（ビルドログに`do_package_write_ipk`があります）。
kasのymlと`meta-ros`のdistroでは指定しておらず、OE-coreの既定（`meta/conf/distro/defaultsetup.conf`の`PACKAGE_CLASSES ?= "package_ipk"`）のままです。
ボードの上には、パッケージのデータベースがありません。

&nbsp;

##### <a id="a-1-perftest"></a>A.1.5 `performance-test`のbbappendとパッチ

ROS 2メッセージの遅れを測る`performance-test`を、Yoctoでビルドするための追加の設定です。
`performance-test`は、CMakeのビルドの中で、ヘッダーライブラリ4つを`git clone`します。
Yoctoは`do_compile`の間のネットワークの使用を禁じるので（既定でネットワークを使えるのは`do_fetch`だけ。[BitBakeのマニュアル](https://docs.yoctoproject.org/bitbake/bitbake-user-manual/bitbake-user-manual-metadata.html)の`network`の項）、そのままではビルドできません。

`performance-test_%.bbappend`は、次の4つの処理をします。

1. 4つのヘッダーライブラリをBitBakeのフェッチャーで取得する（`SRC_URI`）。
2. 取得したソースを、`do_configure`の前にビルドディレクトリの`external/`へコピーする。
3. パッチ`0001-Use-prefetched-third-party-sources.patch`で、CMakeの`ExternalProject`の`GIT_REPOSITORY`、`GIT_TAG`、`GIT_SHALLOW`を`DOWNLOAD_COMMAND ""`に置き換え、cloneを止める。
4. 取り込むライブラリのライセンスを`LICENSE`と`LIC_FILES_CHKSUM`に追加する。

取得するライブラリのタグとコミットは、upstreamの`CMakeLists.txt`が指定するタグと同じです。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-4"></a>表A-4　`performance-test`が取得するライブラリ</em>

| ライブラリ | タグ | コミット | ライセンス |
|---|---|---|---|
| `tclap` | `1.4.0-rc1` | `799a8b1f99818e39fee19d0601030770af1221e1` | MIT |
| `rapidjson` | `v1.1.0` | `f54b0e47a08782a6131cc3d60f94d038fa6e0a51` | MIT |
| `tabulate` | `v1.4` | `57b1032aff2d8b115a56d20c2584170bae0ff852` | MIT（同梱の`optional-lite`と`variant-lite`はBSL-1.0、`termcolor`はBSD-3-Clause） |
| `sole` | `1.0.2` | `e4678426147adb9d4f9f978c9560a7d0343b8c32` | Zlib |

GCC 15への対処は、このレシピだけに`CXXFLAGS:append = " -Wno-template-body"`を追加する1行です。
`rapidjson` v1.1.0の`GenericStringRef::operator=`は、`const`メンバーへ代入するコードで、使われません。
GCC 15は、インスタンス化されないテンプレート本体でも、これを`-Wtemplate-body`のエラーにします。
upstreamが指定する版は変えず、診断だけを止めました。

bbappendの要点は次の部分です。
`SRC_URI`で取得し、`do_configure`の前にコピーする2か所と、GCC 15への1行です。

```shell:recipes-ros/performance-test/performance-test_%.bbappend
SRC_URI += " \
    file://0001-Use-prefetched-third-party-sources.patch \
    git://github.com/mirror/tclap.git;protocol=https;nobranch=1;name=tclap;destsuffix=perf-test-external/tclap \
    (rapidjson、tabulate、sole も同じ形)
"

do_configure:prepend() {
    mkdir -p ${B}/external
    cp -r ${UNPACKDIR}/perf-test-external/. ${B}/external/
}

CXXFLAGS:append = " -Wno-template-body"
```

全文とパッチ（`0001-Use-prefetched-third-party-sources.patch`）は公開していません。

&nbsp;

##### <a id="a-1-6"></a>A.1.6 `rtla`のレシピ

起床遅れの内訳を測る`rtla`の入れ方です。
`rtla`は、自作レイヤーにレシピがありません。
`meta-openembedded`（`meta-oe`）のレシピを、`rt-bench-image.bb`の`IMAGE_INSTALL:append`に`rtla`と書くだけで入れています。
版はカーネルと同じ`6.18.52`で、2026-11-21に追加しました。

&nbsp;

##### <a id="a-1-7"></a>A.1.7 `bench-common.cfg`の全文

標準とRTの両方に追加する設定フラグメントの全文です。
コメントの中のオプション名の例だけ、`<名前>`に置き換えています。
`# CONFIG_WLAN is not set`と`# CONFIG_BT is not set`は、コメントではなく無効化の指定です。
コメントでオプション名に`CONFIG_`を付けない理由は、[A.3 ビルドと起動でつまずいた点と対処](#a-3)の「設定フラグメントのコメントが設定として読まれる」に書きました。

<details>
<summary>bench-common.cfgの全文（クリックで開く）</summary>

```shell:recipes-kernel/linux/files/bench-common.cfg
# 標準カーネルと PREEMPT_RT カーネルの両方に適用する共通設定
# 「# CONFIG_<名前>」で始まる行は無効化の指定と解釈されるため、コメントではオプション名に CONFIG_ を付けない

# PREEMPT_RT が依存する。標準カーネルにも入れて、PREEMPT 以外の設定をそろえる
CONFIG_EXPERT=y

# 実行中のカーネル設定を /proc/config.gz から確認できるようにする
CONFIG_IKCONFIG=y
CONFIG_IKCONFIG_PROC=y

CONFIG_HIGH_RES_TIMERS=y

# NO_HZ_FULL は入れない。両カーネルで条件をそろえるため既定のままにする

CONFIG_FTRACE=y
CONFIG_FUNCTION_TRACER=y
CONFIG_SCHED_TRACER=y

# IRQSOFF_TRACER は入れない。RT カーネルで計測に影響するため

CONFIG_CPU_FREQ_GOV_PERFORMANCE=y
CONFIG_CPU_ISOLATION=y

# lttng-modules（ROS 2 の tracetools → lttng-tools が推奨パッケージとして引き込む）が、カーネル 5.7 以降で必要とする。
# プローブを仕掛けない限り実行時の負荷はほぼなく、両カーネルに同じく入れるので比較条件は変わらない
CONFIG_KPROBES=y

# OS 内部の遅れを、割り込みが入るまでとスレッドが動き出すまでに分けて測る（timerlat、osnoise）。
# 両カーネルに同じく入れる。トレーサを有効にしない限り測定には影響しない見込み
CONFIG_TIMERLAT_TRACER=y
CONFIG_OSNOISE_TRACER=y

# ROCK 5C の無線モジュールが技適を取っているか不明なため、Wi-Fi と Bluetooth のドライバを外して電波を出せない状態にする。
# 両カーネルに同じく入れるので比較条件は変わらない
# CONFIG_WLAN is not set
# CONFIG_BT is not set
```

</details>

このファイルで指定していないカーネルの設定は、次のとおり既定のままです。

- **タイマ**：`HZ`と`NO_HZ`は指定せず、既定（`CONFIG_HZ=250`、`CONFIG_NO_HZ_IDLE=y`）
- **ガバナ**：既定は`CONFIG_CPU_FREQ_DEFAULT_GOV_SCHEDUTIL=y`で、`ARM_SCMI_CPUFREQ=y`
- **デバッグ**：`DEBUG_SPINLOCK`、`LOCKDEP`、`KASAN`、`KCSAN`、`DEBUG_PAGEALLOC`、`PROVE_LOCKING`は無効で、`SLUB_DEBUG=y`（`SLUB_DEBUG_ON`は無効）

設定フラグメントの検証（`do_kernel_configcheck`）では、`CONFIG_SND_SOC_ROCKCHIP`が見つからないというINFOだけが出ました。
指定した4つ（`TIMERLAT_TRACER`、`OSNOISE_TRACER`、`WLAN`、`BT`）は反映されています。

&nbsp;

##### <a id="a-1-8"></a>A.1.8 標準とRTの`.config`の差（全34行）

Yocto標準とYocto RTの、カーネルの`.config`の差の全文です。
準備編の[2.1 3つのOSの構成](#21-3つのosの構成)で「設定フラグメント1つの違い」と書いたものの中身にあたります。
測定イメージ（`20261121-m5`）のビルドで作られた`.config`を、`diff`で比べました（`<`がYocto標準、`>`がYocto RT）。

<details>
<summary>標準とRTの.configの差（クリックで開く）</summary>

```text
< # CONFIG_PREEMPT_NONE is not set
< # CONFIG_PREEMPT_VOLUNTARY is not set
< # CONFIG_PREEMPT_RT is not set
> CONFIG_PREEMPT_RT=y
> # CONFIG_PREEMPT_RT_NEEDS_BH_LOCK is not set
> CONFIG_RCU_BOOST=y
> CONFIG_RCU_BOOST_DELAY=500
< # CONFIG_SCHED_PROXY_EXEC is not set
< CONFIG_NUMA_BALANCING=y
< CONFIG_NUMA_BALANCING_DEFAULT_ENABLED=y
< CONFIG_ARM64_CONTPTE=y
< CONFIG_ARCH_WANT_PMD_MKWRITE=y
< CONFIG_SOFTIRQ_ON_OWN_STACK=y
< CONFIG_QUEUED_RWLOCKS=y
< CONFIG_COMPACT_UNEVICTABLE_DEFAULT=1
> CONFIG_COMPACT_UNEVICTABLE_DEFAULT=0
< CONFIG_ARCH_ENABLE_THP_MIGRATION=y
< # CONFIG_PERSISTENT_HUGE_ZERO_FOLIO is not set
< CONFIG_MM_ID=y
< CONFIG_TRANSPARENT_HUGEPAGE=y
< CONFIG_TRANSPARENT_HUGEPAGE_ALWAYS=y
< # CONFIG_TRANSPARENT_HUGEPAGE_MADVISE is not set
< # CONFIG_TRANSPARENT_HUGEPAGE_NEVER is not set
< CONFIG_THP_SWAP=y
< # CONFIG_READ_ONLY_THP_FOR_FS is not set
< # CONFIG_NO_PAGE_MAPCOUNT is not set
< CONFIG_ARCH_SUPPORTS_HUGE_PFNMAP=y
< CONFIG_ARCH_SUPPORTS_PMD_PFNMAP=y
< # CONFIG_NETFILTER_XTABLES_LEGACY is not set
< # CONFIG_EFI_DISABLE_RUNTIME is not set
> CONFIG_EFI_DISABLE_RUNTIME=y
< CONFIG_LEDS_TRIGGER_CPU=y
< # CONFIG_DEBUG_MUTEXES is not set
< # CONFIG_DEBUG_RWSEMS is not set
```

</details>

ボード上での確かめ方は、準備編の[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)の確認項目のとおりです。

&nbsp;

##### <a id="a-1-9"></a>A.1.9 測定イメージのパッケージの版

測定に使ったYoctoのイメージに入っている、主なパッケージの版です。
値は、Yocto RTのイメージ（`20261121-m5-rt`）の`image.manifest`（1,514行）によります。
標準とRTの`image.manifest`は、1,514行とも同じです。
カーネルのパッケージ名と`uname`の文字列にある`yocto-standard`は、標準とRTの両方で使うレシピ（`linux-yocto`）の名前で、RTのイメージでも同じです。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-5"></a>表A-5　測定イメージの主なパッケージの版</em>

| 区分 | パッケージ | 版 |
|---|---|---|
| カーネル | `kernel-6.18.52-yocto-standard-00160-g364c4b44ab2d` | `6.18.52+git0+2184786cc3_364c4b44ab` |
| ブートローダー | `u-boot-extlinux` | `1:2026.01` |
| Cライブラリ | `libc6`（glibc） | `2.43+git0+1c9988e525` |
| C++ ライブラリ | `libstdc++6` | `15.3.0` |
| 測定ツール | `rt-tests` | `1:2.10` |
| 測定ツール | `stress-ng` | `0.20.01` |
| 測定ツール | `trace-cmd` | `3.1.5` |
| 測定ツール | `rtla` | `6.18.52` |
| 測定ツール | `performance-test` | `2.3.0-1` |
| GPIO | `libgpiod`、`libgpiod-tools`、`libgpiod-manager-cfg` | `2.2.4` |
| ROS 2 | `rclcpp`、`rclcpp-action`、`rclcpp-components`、`rclcpp-lifecycle` | `28.1.22-1` |
| ROS 2 | `rcl` | `9.2.11-1` |
| ROS 2 | `rmw` | `7.3.4-1` |
| ROS 2 | `rmw-fastrtps-cpp` | `8.4.4-1` |
| ROS 2 | `fastrtps` | `2.14.7-1` |
| ROS 2 | `rmw-cyclonedds-cpp` | `2.2.4-1` |
| ROS 2 | `cyclonedds` | `0.10.5-1` |
| ROS 2 | `ament-cmake` | `2.5.6-2` |
| トレース | `lttng-tools` | `2.14.1` |
| 言語 | `python3-core` | `3.14.7` |
| シェルと基本ツール | `busybox` | `1.37.0` |
| シェルと基本ツール | `util-linux` | `2.41.5` |
| シェルと基本ツール | `procps` | `4.0.6` |
| 初期化 | `systemd` | `1:259.5` |
| ログイン | `openssh` | `10.3p1` |
| 自作 | `rt-bench-m2`、`rt-bench-m5` | `1.0.0` |
| 自作 | `rt-bench-network` | `1.0` |

`libgpiod`を入れたことで、`libgpiod-manager-cfg`、`libglib-2.0-utils`、`shunit2`の3つが増えました。
`gpio-manager`はrootfsに入らないので、常駐するサービスは増えていません。

&nbsp;

##### <a id="a-1-10"></a>A.1.10 `.wic`の区画とハッシュ

microSDに書き込む`.wic`の中身の区画と、測定イメージのハッシュです。
`.wic`のGPTは、`meta-rockchip`の`files/wic/rockchip.wks`のままです。
区画は次の9つで、rootfsは9番目です（実機では`mmcblk1p9`）。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-6"></a>表A-6　`.wic`の区画</em>

| 番号 | 区画名 | 開始セクタ | 大きさ | 中身 |
|---|---|---|---|---|
| 1 | `loader1` | 64 | 3552KiB（7104セクタ） | `idbloader`（U-Bootのspl）。`rawcopy`で`SPL_BINARY`を書く |
| 2 | `v_storage` | 7168 | 256KiB（512セクタ） | ベンダーの保存領域（シリアル番号やMACアドレスなど） |
| 3 | `reserved` | 7680 | 192KiB（384セクタ） | 使わない |
| 4 | `reserved1` | 8064 | 32KiB（64セクタ） | 旧DRMキー用 |
| 5 | `uboot_env` | 8128 | 32KiB（64セクタ） | U-Bootの環境 |
| 6 | `reserved2` | 8192 | 4096KiB（8192セクタ） | 旧パラメータとATAGS用 |
| 7 | `loader2` | 16384 | 4096KiB（8192セクタ） | U-Boot本体（`u-boot.itb`）。`rawcopy`で書く |
| 8 | `atf` | 24576 | 4096KiB（8192セクタ） | ATFとOP-TEEなどの置き場 |
| 9 | `rootfsA`（`/`） | 32768 | ファイルシステムは683.2MB（ext4） | rootfs。`/boot/extlinux/extlinux.conf`と`/boot/fitImage`もここにある |

ビルドしたままのイメージでは、rootfsの区画は広がりません。
`.wic`のファイルは、測定イメージで775,247,872バイト（RT）と775,020,544バイト（標準）です。

測定イメージ（`20261121-m5`）の`.wic`のSHA-256は、次のとおりです。
これは私がビルドしたイメージの記録で、自分でビルドしたイメージとは一致しません（ビルドの日時がファイルに入るため、ビット単位の再現は保証されません）。
自分でビルドしたイメージでは、コピー元（WSL側の`.wic`）とコピー先（Windows側の`.img`）でSHA-256を求め、値が一致することで、コピーの途中で壊れていないかを確かめます。
手順は「[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)」にあります。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-7"></a>表A-7　`.wic`のSHA-256</em>

| 版 | ファイル名 | SHA-256 |
|---|---|---|
| Yocto標準 | `rt-bench-image-jazzy-rock-5c.rootfs-20261121105016.wic` | `82a8384c6b6865a3ff939fa0266bb98502e88aa6e24dea2e0ffe227922f54f3c` |
| Yocto RT | `rt-bench-image-jazzy-rock-5c.rootfs-20261121105705.wic` | `5a13ee043a919dfb8cbe490b975f9af5c4d14cc692af5335ff5fe130b4e54d5b` |

&nbsp;

##### <a id="a-1-11"></a>A.1.11 測定ノードとDDS

イメージに入れた測定ノードの作り方と、測定で使ったDDSです。
イメージの内容（`rt-bench-image.bb`）は、準備編の[2.2 Yoctoのイメージを作る](#22-yoctoのイメージを作る)のとおりです。
`connman`を外したことで、`iptables`もイメージから無くなりました。

- **測定ノードのレシピ**：
  `inherit ros_distro_jazzy ros_superflore_generated ros_ament_cmake pkgconfig`で作っています。
  依存するのは`rclcpp`、`std-msgs`、`libgpiod`です。
- **実行ファイルの場所**：
  `/opt/ros/jazzy/lib/rt_bench_*/`にあり、`/usr/bin/`に同名のシンボリックリンクを置いています。
  RUNPATHが無いので、実行する前に`. /opt/ros/jazzy/setup.sh`が要ります。
- **DDS**：
  `RMW_IMPLEMENTATION=rmw_fastrtps_cpp`（Fast DDS）を、測定のときに環境変数で指定しています。
  イメージにはCyclone DDS（`cyclonedds`）も入っています。
  DDSの設定は、既定のまま変えていません。

&nbsp;

##### <a id="a-1-12"></a>A.1.12 起動時に出るメッセージのうち測定に関係しないもの

Yoctoのイメージを起動したときのログに出る、測定に関係しないエラーや警告です。
いずれが出ても、測定は同じように動きます。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-8"></a>表A-8　測定に関係しない起動時のメッセージ</em>

| メッセージ | 出る理由 |
|---|---|
| `opteed_fast`の初期化エラー（BL31） | OP-TEEを使わない構成 |
| `Card did not respond to voltage select`（U-Boot） | eMMCのモジュールを外していて、スロットが空 |
| `cfg80211: failed to load regulatory.db` | `CFG80211=m`のまま残るカーネルで、`regulatory.db`が無い |
| `EXT4-fs recovery complete` | 電源を切って終了したため、ファイルシステムが回復した |
| `panthor … mali_csffw.bin failed with error -2` | GPUのファームウェアが無い。測定ではGPUを使わない |

&nbsp;

##### <a id="a-1-13"></a>A.1.13 別のSoCへ移すときに差し替える箇所

この記事の構成を別のSoCやボードへ移すときに、差し替えが要る箇所の一覧です。
移す手順そのものは、本記事の範囲外です。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-9"></a>表A-9　別のSoCへ移すときに差し替える箇所</em>

| 箇所 | このボードでの値 | 書いてある場所 |
|---|---|---|
| マシンの定義 | `rock-5c.conf`（`meta-rockchip`の`rock-5a.conf`を元にした）。SoCの共通部分`rk3588s.inc`を読み込み、デバイスツリー`rockchip/rk3588s-rock-5c.dtb`とU-Bootの`rock-5c-rk3588s_defconfig`を指定する | 自作レイヤーの`conf/machine/rock-5c.conf` |
| カーネルの`.config`の土台 | `KBUILD_DEFCONFIG = "defconfig"`（arm64の`defconfig`）に、yocto-kernel-cacheの設定（コミット`2184786cc3`）と、自作の設定フラグメント（`bench-common.cfg`、RTは`preempt-rt.cfg`も）を重ねる | `meta-rockchip`の`rk3588s.inc`、OE-coreの`linux-yocto_6.18.bb`（`SRCREV_meta`） |
| カーネルのソース | `linux-yocto` 6.18.52（コミット`364c4b44ab`） | OE-coreの`linux-yocto_6.18.bb`（`SRCREV_machine`） |
| ブートチェーン | DDRの初期化（TPL）とBL31（`trusted-firmware-a`）は、Rockchipが配るバイナリ（rkbin）を使う（`ROCKCHIP_CLOSED_TPL = "1"`、`rockchip-rkbin-tf-a`） | `meta-rockchip`の`rk3588s.inc` |
| GPIO | 測定ノードの既定値は`/dev/gpiochip4`で、入力がライン5（ピン38）、出力がライン9（ピン40）。別のボードでは、タイマのずれの測定は`--gpio-chip`と`--gpio-line`、外部入力への応答の測定は`--gpio-in-line`と`--gpio-out-line`で変える | 測定ノードのソース（`m2_node.cpp`、`m5_common.hpp`） |
| CPUの番号 | 測定するプログラムはCPU4・5のどちらか1つ（A76）、隔離した構成はCPU6・7。big.LITTLEのコアの並びはSoCで違う | 検証編の[3.1 測定の条件と方法](#31-測定の条件と方法) |

&nbsp;

#### <a id="a-2"></a>A.2 Ubuntuのパラメータ

&nbsp;

Ubuntuの準備で使った設定値のうち、長い値と設定ファイルの全文です。
本文の[2.3 Ubuntuを測定できる状態にする](#23-ubuntuを測定できる状態にする)の表を補います。

| 節 | 内容 |
|---|---|
| [A.2.1 イメージのハッシュとサイズ](#a-2-1) | 元のイメージと編集済みのイメージのSHA-256 |
| [A.2.2 無線ドライバの`blacklist`（全文）](#a-2-2) | ドライバを止める設定ファイルの全文 |
| [A.2.3 cloud-initの種（要点）](#a-2-3) | 初回起動の設定の要点 |
| [A.2.4 .debの一覧と取得元](#a-2-4) | 集めた.debと取得元 |
| [A.2.5 パッケージと測定ツールの版](#a-2-5) | Ubuntuに入れたパッケージの版 |
| [A.2.6 測定ノードのビルド設定](#a-2-6) | `colcon`のビルドの設定 |

&nbsp;

##### <a id="a-2-1"></a>A.2.1 イメージのハッシュとサイズ

使ったubuntu-rockchipのイメージの取得元と、編集の前後のハッシュです。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-10"></a>表A-10　Ubuntuのイメージのハッシュとサイズ</em>

| 項目 | 値 |
|---|---|
| ダウンロード元 | `https://github.com/Joshua-Riek/ubuntu-rockchip/releases/download/v2.4.0/ubuntu-24.04-preinstalled-server-arm64-rock-5c.img.xz` |
| リリース | v2.4.0（2024-10-23） |
| `.img.xz`のサイズ | 1,111,697,220バイト |
| `.img.xz`のSHA-256 | `3050778cce802abdb7ceb5408d1b1d6931586cf8a5204cbc19b26049e27501a9`（リリースの`.sha256`と一致） |
| 展開した元の`.img`のSHA-256 | `64ef418a8a19cd9d96c8097f7ec2c92e37d3da268d610ecda5536dd087117625`（4,820,303,872バイト） |
| 編集済みの`.img` | `ubuntu-24.04-server-rock-5c-rtbench.img`（4,820,303,872バイト） |
| 編集済みの`.img`のSHA-256 | `34ae3ee5d66fe712fd2742d9b0ff4ced9a6af02fb6fbd0f759ece1a8f7815a5e` |

編集済みの`.img`のSHA-256は、私が編集したイメージの値です。
自分で編集したイメージとは一致しません。

&nbsp;

##### <a id="a-2-2"></a>A.2.2 無線ドライバの`blacklist`（全文）

Ubuntuで無線モジュールのドライバを読み込ませないための設定の全文です。
`/etc/modprobe.d/rtbench-no-wireless.conf`には、各モジュールに`blacklist`と`install … /bin/false`の2行を書いています。

<details>
<summary>blacklistの全文（クリックで開く）</summary>

```text:/etc/modprobe.d/rtbench-no-wireless.conf
blacklist aic8800_fdrv_usb
install aic8800_fdrv_usb /bin/false
blacklist aic_load_fw_usb
install aic_load_fw_usb /bin/false
blacklist aic_btusb_usb
install aic_btusb_usb /bin/false
blacklist aic8800_fdrv
install aic8800_fdrv /bin/false
blacklist aic8800_bsp
install aic8800_bsp /bin/false
blacklist aic8800_btlpm
install aic8800_btlpm /bin/false
blacklist btusb
install btusb /bin/false
blacklist rtk_btusb
install rtk_btusb /bin/false
blacklist hci_uart
install hci_uart /bin/false
blacklist btsdio
install btsdio /bin/false
blacklist btmtksdio
install btmtksdio /bin/false
blacklist btmrvl_sdio
install btmrvl_sdio /bin/false
blacklist bfusb
install bfusb /bin/false
blacklist ath3k
install ath3k /bin/false
blacklist bpa10x
install bpa10x /bin/false
blacklist bcm203x
install bcm203x /bin/false
```

</details>

実際のファイルの先頭には、無線を読み込ませない理由を書いた英語のコメントが2行あります（記事では省略しています）。

カーネルの起動引数には、`/etc/kernel/cmdline`と`/boot/extlinux/extlinux.conf`の`append`行の末尾に、次を追加しました。

```text
module_blacklist=aic8800_fdrv_usb,aic_load_fw_usb,aic_btusb_usb,aic8800_fdrv,aic8800_bsp,aic8800_btlpm,btusb,rtk_btusb,hci_uart,btsdio,btmtksdio,btmrvl_sdio,bfusb,ath3k,bpa10x,bcm203x
```

無線のほかに、測定の邪魔になる自動更新と定期実行も止めています。
mask（`/dev/null`へのsymlink）にしたユニットは次のとおりです。

- **無線**：
  `wpa_supplicant.service`、`bluetooth.service`
- **自動更新と定期実行**：
  `apt-daily.timer`、`apt-daily.service`、`apt-daily-upgrade.timer`、`apt-daily-upgrade.service`、`unattended-upgrades.service`、`motd-news.timer`、`update-notifier-download.timer`、`update-notifier-motd.timer`、`fwupd-refresh.timer`

`/etc/apt/apt.conf.d/20auto-upgrades`と`10periodic`では、`Update-Package-Lists`、`Unattended-Upgrade`、`Download-Upgradeable-Packages`、`AutocleanInterval`を0にしました。

&nbsp;

##### <a id="a-2-3"></a>A.2.3 cloud-initの種（要点）

初回の起動でネットワークとログインを設定する、cloud-initの種の要点です。
イメージの1つ目の区画（ラベル`CIDATA`）に、`network-config`と`user-data`を置きました。

- **`network-config`（netplan v2）**：
  `en*`と`eth*`の両方に、`192.168.50.2/24`を固定する。
  `dhcp4`、`dhcp6`、`accept-ra`は無効で、ゲートウェイとDNSは無い。
  `optional: true`にして、ケーブルが無いときに`systemd-networkd-wait-online`が約2分待たないようにしている。
  cloud-initは、初回の起動で`/etc/netplan/50-cloud-init.yaml`を作る。
- **`user-data`**：
  - ホスト名は`rock-5c-ubuntu`（`preserve_hostname: false`）
  - `disable_root: false`、`ssh_pwauth: true`
  - `ubuntu`ユーザーと`root`に、PCの`ssh`公開鍵（ed25519）を登録する
  - `chpasswd.expire: false`にして、初回ログインでパスワードの変更を求めない。`ubuntu`にはシリアルコンソール用の予備のパスワードを設定した
- **ルートのファイル**：
  `/root/.ssh/authorized_keys`（0600）に同じ公開鍵を置き、`/etc/ssh/sshd_config.d/10-rtbench.conf`に`PermitRootLogin prohibit-password`と`PubkeyAuthentication yes`を書いた。
  `10-`で始めて、元の`60-cloudimg-settings.conf`より先に読ませる。

公開鍵の値と、付属のコメント（利用者名とホスト名）、予備のパスワードは、載せません。
予備のパスワードは、直結のネットワークだけで使う前提で設定したもので、ほかのネットワークにつなぐ場合は`ssh_pwauth: false`にして種を作り直す必要があります。

&nbsp;

##### <a id="a-2-4"></a>A.2.4 .debの一覧と取得元

ボードをインターネットにつながずに入れた.debの、一覧と取得元です。

- **一覧**：
  ボードに入れた.deb 440個の一覧は`_pkglist.txt`、取得元のaptの設定は`_apt-sources-used.txt`に残してあります。
  この一覧は公開していません。
- **取得元**：
  - `http://ports.ubuntu.com/ubuntu-ports`の`noble`、`noble-updates`、`noble-security`（`main`と`universe`）
  - `http://packages.ros.org/ros2/ubuntu`の`noble main`
- **集めた日**：
  2026-11-23時点です。
- **入れたパッケージ（名前を指定したもの）**：
  `ros-jazzy-ros-base`、`ros-jazzy-performance-test`、`ros-dev-tools`、`rt-tests`、`stress-ng`、`cmake`、`git`、`pkg-config`、`autoconf`、`automake`、`libtool`、`autoconf-archive`、`python3-dev`。
  `trace-cmd`と`build-essential`はイメージに入っています。

&nbsp;

##### <a id="a-2-5"></a>A.2.5 パッケージと測定ツールの版

Ubuntuで測定に使ったパッケージと測定ツールの版です。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-a-11"></a>表A-11　Ubuntuのパッケージと測定ツールの版</em>

| 項目 | 版 |
|---|---|
| `rclcpp` | 28.1.23-1noble.20261105 |
| Fast DDS（`fastrtps`） | 2.14.7 |
| `rmw-fastrtps-cpp` | 8.4.5 |
| `performance-test` | 2.3.0 |
| `stress-ng` | 0.17.06（gcc 13.2.0でビルドされたもの） |
| `rt-tests` | 2.5-1（`cyclictest V 2.50`） |
| `libc6` | 2.39-0ubuntu8.3 |
| `libgpiod` | 2.3.2（ソースからビルド） |
| `trace-cmd` | イメージに入っているもの。`apt`にある版は3.2 |

`libgpiod-2.3.2.tar.xz`は、`https://mirrors.edge.kernel.org/pub/software/libs/libgpiod/libgpiod-2.3.2.tar.xz`から取得しました。
SHA-256は`dc48fb87cd72019745acb201599caf559556b5d913844df0ed011067d19e9a6b`です。

&nbsp;

##### <a id="a-2-6"></a>A.2.6 測定ノードのビルド設定

Ubuntuで測定ノードをビルドしたときの設定です。
Yoctoのビルドとの違いは、ボードの上でビルドしたことです。

- **ビルド**：
  ボードで`colcon build`を実行した（クロスビルドはしない）。
  ソースは、Yoctoのレシピ`rt-bench-m2`と`rt-bench-m5`の`files/`の中身をそのまま使った。
- **`CMAKE_BUILD_TYPE`**：
  `Release`（`-O2 -DNDEBUG`）。
  `CMAKE_CXX_FLAGS`は空で、`-mcpu`は無指定。
- **ビルドの場所と日**：
  `/root/ws/build`、2026-11-22
- **実行時の環境**：
  測定スクリプト（`rb_board.sh`）が`. /opt/ros/jazzy/setup.sh`を読んでから、`m2_node`、`m5_direct`、`m5_ros_in`、`m5_ros_out`を名前だけで呼ぶ。
  名前だけで呼べるように実行ファイルをどこに置いたかは、記録していない。

&nbsp;

#### <a id="a-3"></a>A.3 ビルドと起動でつまずいた点と対処

&nbsp;

準備編のYoctoとUbuntuの準備で、ビルドと起動でつまずいた点と、その対処です。
起動時のメッセージのうち測定に関係しないもの（OP-TEEの初期化エラー、GPUのファームウェアが無いことなど）は、[A.1 Yoctoのパラメータ](#a-1)にまとめます。

:::column:カーネルのモジュールが1つも入らなかった
- 原因：
  `linux-yocto`ではEthernet（`stmmac`、`dwmac-rk`、`r8169`）やPCIe・USB3のPHYがモジュールになる。
  `meta-rockchip`のほかのボードと同じく`MACHINE_EXTRA_RRECOMMENDS`に`kernel-modules`を書いても、`packagegroup-base`を含まない`ros-image-core`では入らない
- 対処：
  `MACHINE_ESSENTIAL_EXTRA_RRECOMMENDS`に書いた（`rock-5c.conf`）
- 注意：
  マシンの定義に書くと、そのマシンのすべてのイメージにすべてのモジュールが入る。
  製品では、イメージの側で要るモジュールだけを入れるか、Ethernetなどを`=y`で組み込む方法もある
:::

:::column:libidn2-nativeのビルドが失敗した
- 原因：
  libtoolが`.libs/libunistring.a`を消してから読もうとして、`do_install`が止まった。
  16並列のビルドでの競合と見られる
- 対処：
  `bitbake -c cleansstate libidn2-native`の後にビルドし直すと通った。
  レシピと設定は変えていない
:::

:::column:performance-testがそのままではビルドできなかった
- 原因：
  CMakeのビルドの中でヘッダーライブラリを`git clone`する（Yoctoはコンパイル中のネットワークの使用を禁じている）。
  また、同梱のrapidjsonのコードがGCC 15でエラーになる
- 対処：
  付録Aの「[A.1.5 `performance-test`のbbappendとパッチ](#a-1-perftest)」のとおり
:::

:::column:起動に約1分かかる
- 原因：
  通常の起動の`dmesg`には約44.2秒の空白がある。
  起動引数に`initcall_debug`を追加した別の起動で測ると、カーネルの初期化処理`init_kprobe_trace`（kprobeのイベントの初期化）に約42.5秒かかっていた。
  kprobeのイベントは、`CONFIG_KPROBES=y`にしたことで有効になる。
  上流の報告では、この処理は約230msで終わる。
  約42.5秒かかる理由は分かっていない
- 影響：
  起動した後の動作は正常。
  Yocto標準とYocto RTで同じ設定なので、比べる条件はそろっている。
  `BAD_RECOMMENDATIONS`で`lttng-modules`を外せば、`CONFIG_KPROBES`は不要になる見込み
:::

:::column:設定フラグメントのコメントが設定として読まれる
- 原因：
  設定フラグメントでは`# CONFIG_<オプション名> is not set`の形の行が無効化の指定になり、`# CONFIG_`で始まるコメントも無効化の指定として読まれる
- 対処：
  `bench-common.cfg`のコメントでは、オプション名に`CONFIG_`を付けない
:::

:::column:libgpiodの版がOSで違う
- 原因：
  測定ノードは`libgpiod` v2のAPIで書いた。
  Ubuntuのaptの版はv1
- 対処：
  Yoctoは`meta-oe`の2.2.4（v2）をそのまま使い、Ubuntuはv2をソースからビルドした。
  Ubuntuの手順は「[2.3.4 追加したソフトウェア](#s2-3-4)」にある
:::

&nbsp;

### 付録B：検証編の再現手順とデータ

&nbsp;

付録Bは、検証編の測定を同じ条件で繰り返すための情報です。
図と表の元の数値と、測定1回ごとの生データ（`m2.bin`、`summary.json`など）は公開していません。

&nbsp;

#### <a id="b-commands"></a>B.1 測定条件の全文

&nbsp;

測定のコマンドは、次のとおりです（優先度あり、負荷ありの例。Ubuntu、Yocto標準、Yocto RTで同じです）。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-b-1"></a>表B-1　測定のコマンド</em>

| 指標 | コマンド |
|---|---|
| カーネルの起床遅れ | `cyclictest -q -i 1000 -a -t -D 300 -h 10000 --histfile=<出力先>/hist.txt -p 80 -m` |
| ROS 2タイマのずれ | `chrt -f 80 taskset -c 4 m2_node --period-us 1000 --duration-s 300 --mlockall --out <出力先>/m2` |
| ROS 2メッセージの遅れ（subscriber） | `chrt -f 80 taskset -c 5 perf_test -c rclcpp-single-threaded-executor -m Array1k -r 1000 --reliability RELIABLE --history KEEP_LAST --history-depth 10 --ignore 3 --wait-for-matched-timeout 30 -p 0 -s 1 --expected-num-pubs 1 --max-runtime 303 -l <出力先>/sub.csv` |
| ROS 2メッセージの遅れ（publisher） | `chrt -f 80 taskset -c 4 perf_test -c rclcpp-single-threaded-executor -m Array1k -r 1000 --reliability RELIABLE --history KEEP_LAST --history-depth 10 --ignore 3 --wait-for-matched-timeout 30 -p 1 -s 0 --expected-num-subs 1 --max-runtime 300 -l <出力先>/pub.csv` |
| OSだけの応答 | `chrt -f 80 taskset -c 4 m5_direct --count 46000 --duration-s 420 --mlockall --out <出力先>/m5a` |
| ROS 2経由の応答 | `m5_ros_out`（CPU5、`--duration-s 450`）と`m5_ros_in`（CPU4、`--duration-s 420`）を、`chrt -f 80 taskset -c <CPU>`と`--count 46000 --mlockall`で起動 |
| 負荷 | `stress-ng --cpu 8 --cpu-method matrixprod --vm 2 --vm-bytes 512M --io 1 --timeout 900s --metrics-brief` |

条件ごとの違いは次のとおりです。

| 条件 | 違い |
|---|---|
| <span style="white-space: nowrap">優先度なし</span> | `chrt -f 80`を付けず、`--mlockall`も渡しません。<br>`cyclictest`には`-p 80 -m`の代わりに`--policy=other`を渡します。 |
| <span style="white-space: nowrap">隔離した構成</span> | 測定をCPU6・7に置き（`cyclictest`は`-a 6,7 -t 2`）、負荷を`taskset -c 0-5`で起動します。 |
| <span style="white-space: nowrap">`rtla`</span> | `rtla timerlat hist -k -H 0 -d <時間>s -c <CPU> -E 1000 -P f:80 --no-aa`で動かしました。 |

&nbsp;

#### <a id="b-isolation"></a>B.2 隔離の起動引数の書き換え

&nbsp;

検証編の[3.3 結果：Yocto RTのチューニング](#33-結果：yocto-rtのチューニング)の、隔離した構成で使った起動引数の書き換えです。
起動引数は、イメージには入れず、ボード上の`/boot/extlinux/extlinux.conf`を書き換えて追加しました。

手順は次のとおりです。

1. 元のファイルを`extlinux.conf.orig`に残す。
2. `APPEND`行の末尾に`isolcpus=domain,managed_irq,6-7 irqaffinity=0-5`を追加し、再起動する。
3. 測定が終わったら、`extlinux.conf.orig`を戻して再起動する。

PCから次のコマンドで、1と2をまとめて行います。

```shell
ssh root@192.168.50.2 'sh -s' <<'EOF'
set -e
F=/boot/extlinux/extlinux.conf
[ -e $F.orig ] || cp -p $F $F.orig
grep -q isolcpus $F || sed -i '/^[[:space:]]*[Aa][Pp][Pp][Ee][Nn][Dd] /s/$/ isolcpus=domain,managed_irq,6-7 irqaffinity=0-5/' $F
grep -i append $F; diff $F.orig $F || true
sync
(sleep 2; reboot) >/dev/null 2>&1 &
EOF
```

要点は、`sed`の行です。
`APPEND`は大文字で書かれているので、`sed`の式は大文字と小文字の両方に合わせています。
`grep -q isolcpus`で、すでに追加済みなら何もしません。
再起動した後は、`/sys/devices/system/cpu/isolated`が`6-7`になっていることを確かめます。

&nbsp;

#### <a id="reenum"></a>B.3 無線モジュールの再列挙（USBのつなぎ直し）

&nbsp;

無線モジュールは`authorized`に0を書いて無効にしましたが、約1,450秒ごとにUSBの再列挙が起きました。
再列挙は、USBの機器が外れて付き直したとカーネルが検出することです。
「[1.2.2 結果の概要](#result-summary)」などの結果の表の値は、再列挙のあった測定を含めたまま集計しています。

- **起きた数**：
  262測定のうち55測定。
  内訳はYocto 45、Ubuntu 10で、Ubuntuの1件は対照実験。
  55測定のうち51測定は測定中に、4測定は測定の前後の準備と終了の間に起きた
- **調べていない測定**：
  隔離の比較のうち、測定だけをCPU6・7に置いた構成と、負荷だけを寄せた構成。
  Ubuntuの`--no-madvise`での、タイマのずれ、メッセージの遅れ、ROS 2経由の応答
- **除いたときの変化**：
  55測定を除いて集計し直すと、条件と指標の組115のうち45で範囲が変わり、残る回数が1回になる組もあった。
  集計し直した値は、Ubuntu・優先度なしが19.4ms、Yocto RT・優先度なしが14.6msで、どちらも残りは1回。
  Yocto標準・優先度ありは151〜162µs
- **並び**：
  優先度ありのROS 2タイマのずれで、Ubuntu、Yocto標準、Yocto RTの順に小さくなる並びは、除いても変わらない
- **表の印**：
  「[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)」の表では、再列挙のあった測定が範囲の端の値を決めているセルに「†」を付けた。
  除いた後の範囲は、次の「[B.4 再列挙のあった測定を除いた範囲](#b-reenum)」にある

&nbsp;

#### <a id="b-reenum"></a>B.4 再列挙のあった測定を除いた範囲

&nbsp;

検証編の[3.2 結果：3つのOSの比較](#32-結果：3つのosの比較)の表で「†」を付けたセルについて、無線モジュールのUSBの再列挙があった測定を除いた範囲です。
単位はµsで、括弧の中は除いた後に残る回数です。

<em style="display:block;color:#93a5b1;font-size:.95rem;line-height:1.3"><a id="tbl-b-2"></a>表B-2　再列挙のあった測定を除いた範囲</em>

| 条件 | OS | 指標 | 全測定 | 除いた後 |
|---|---|---|---|---|
| 優先度なし・負荷あり | Ubuntu | タイマのずれ | 18,601〜19,415 | 19,415（1回） |
| 優先度なし・負荷あり | Yocto標準 | 起床遅れ | 12,833〜18,464 | 12,833〜12,983（2回） |
| 優先度なし・負荷あり | Yocto RT | タイマのずれ | 14,312〜14,581 | 14,581（1回） |
| 優先度なし・負荷あり | Yocto RT | メッセージの遅れ | 16,510〜22,020 | 22,020（1回） |
| 優先度あり・負荷あり | Ubuntu | 起床遅れ | 9,356〜9,536 | 9,356（1回） |
| 優先度あり・負荷あり | Ubuntu | OSだけの応答 | 284〜442 | 284（1回） |
| 優先度あり・負荷あり | Yocto標準 | タイマのずれ | 149〜162 | 151〜162（2回） |
| 優先度あり・負荷あり | Yocto標準 | メッセージの遅れ | 372〜679 | 412〜679（2回） |
| 優先度あり・負荷あり | Yocto RT | メッセージの遅れ | 302〜403 | 403（1回） |
| 優先度あり・負荷なし | Ubuntu | タイマのずれ | 209〜219 | 209（1回） |
| 優先度あり・負荷なし | Ubuntu | OSだけの応答 | 158〜241 | 241（1回） |
| 優先度あり・負荷なし | Yocto標準 | タイマのずれ | 96.4〜3,040 | 96.4〜153（2回） |
| 優先度あり・負荷なし | Yocto標準 | メッセージの遅れ | 231〜370 | 231〜264（2回） |
| 優先度あり・負荷なし | Yocto標準 | OSだけの応答 | 55.1〜87.8 | 63.3〜87.8（2回） |
| 優先度あり・負荷なし | Yocto RT | タイマのずれ | 93.5〜95.8 | 93.5（1回） |

&nbsp;

#### <a id="external-check"></a>B.5 測定の外から確かめたこと

&nbsp;

測定の結果を、測定とは別の3つの方法で確かめました。

1. **オシロスコープでの較正**：
   外部入力への応答の値を、ピン38の入力とピン40の応答をオシロスコープで見た値と比べました。
   Ubuntu・優先度ありとYocto RT・優先度ありで、負荷あり・負荷なし、OSだけの応答・ROS 2経由の応答の8セルを、各1回120秒測りました。
   オシロスコープの値からボードの値を引いた差の平均は、Ubuntuが+3.84〜+6.90µs、Yocto RTが+3.28〜+5.43µsでした。
   ボードの値のほうが短く出て、どちらも負荷ありのほうが差が大きくなりました。
   この差は補正には使っていません。
2. **パルス数の照合**：
   Unoが出したパルス数と、ボードが数えたイベント数を、測定ごとに照合しました。
   照合した130測定のうち129測定で一致しました。
   一致しなかった1測定は、Yocto RT・優先度あり・負荷なしの、OSだけの応答の1回目です。
   ボードのイベントが137件少なく、カーネルがその入力の変化を受けていませんでした。
   抜けは、測定の途中の1.5秒間とその前後に集まっていて、配線の接触が一時的に途切れたと推定しています。
3. **数値の再計算**：
   レビューで、約1,400の値を生データから計算し直し、食い違いは0件でした。
   あわせて、集計の定義と比べた対象の書き方を訂正しました。

オシロスコープとの比較は、平均と最小で行い、最大は比べていません。

- **数えた集合**：
  ボードは各セル約1.09万件の全パルスを数え、オシロスコープは単発の読み取りで各セル500〜505回だけを数える。
  オシロスコープには取りこぼしがあるので、2つの最大は同じ集合の最大ではない
- **Yocto RTのROS 2経由の応答の最大**：
  ボードとオシロスコープの順に、負荷なしが1,267.88µsと227.14µs、負荷ありが1,251.83µsと540.00µs

本文の数の分母は、数えた対象で違います。

| 分母 | 数えた対象 |
|---|---|
| <span style="white-space: nowrap">369測定</span> | 本測定で行った測定の総数 |
| <span style="white-space: nowrap">262測定</span> | 再列挙を調べた測定の数。<br>3つのOSの比較と、チューニングのうちfair server、深いアイドルの抑止、`MALLOC_ARENA_MAX=1`、Ubuntuの`--vm`なしが入る |
| <span style="white-space: nowrap">43測定</span> | 262測定のうち、ROS 2タイマのずれの測定の数 |
| <span style="white-space: nowrap">130測定</span> | パルス数の照合をした測定の数 |
| <span style="white-space: nowrap">約1,400</span> | 最大や平均など、測定から計算した値の数 |

![Yocto RT・負荷ありのOSだけの応答を、オシロスコープで見た画面](/img/robotics/ros/ros2-yocto-rt-scope-cal-c2-load-m5a.png)
*<a id="fig-b-1"></a>図B-1　オシロスコープの画面。CH2（水色）がピン38の入力パルス、CH1（黄色）がピン40の応答。時間軸は200µs/div、トリガはCH2の立ち上がり1.65V。Yocto RT・負荷ありの、OSだけの応答の較正で撮った1画面で、右の測定値の欄は切り落とした。この条件のオシロスコープの読み取り500回は、平均36.9µs、最大72.4µs*

