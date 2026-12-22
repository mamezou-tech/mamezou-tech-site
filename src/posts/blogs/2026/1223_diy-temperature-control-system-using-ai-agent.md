---
title: AIを活用してドッキングステーションの温度制御システムをDIYしてみた
author: shuji-morimoto
date: 2026-12-23
tags: [DIY, 電子工作, ATtiny13A, 生成AI, advent2026]
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
---
<a id="ds_overview"/></a>
これは[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/)第23日目の記事です。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/ds_overview.jpg)

## ドッキングステーション温度制御システム開発の動機 
気がつけばもうクリスマスシーズン。今年も早かったなぁ。というわけで、2026年ベストバイを発表します。
それは・・・[CalDigit TS4 ドッキングステーション](https://www.caldigit.com/ja/thunderbolt-station-4-ja/)です。
ノートPCがThunderbolt USB-Cケーブル1本で周辺機器と全部つながっちゃいます。

- モニター2台接続(そのうち1台はUSB-Cケーブル1本で電源と映像を供給)
- 電力供給98Wで電源アダプタ不要
- デスクトップがスッキリ(多くの端子は背面にある)
- LANポートあり(サブ開発PCとダイレクト接続)
- USB端子がノートPCの電源ONに連動(地味に便利)
- 静音(大事)
- USB PDで充電も可能

:::info
HDMI端子がないのでThunderbolt 4 / USB4 または DisplayPort 対応モニターのみ接続できます。
:::

ノートPCを持ち歩くにはケーブルを1本抜くだけです。とにかくポート数が多く、PC作業が非常に快適になりました。

地味で必須ではないけれど、デスクセットアップ[^1]に大きく寄与します。
ただし、キーボードは有線なので切り替えが必要です😢

気になるのが発熱です。アルミの筐体がヒートシンクを兼ねているので、熱くなるのは仕方ありません。

そこで「いつもありがとう」の気持ちを込めて、冷却ファンを使った温度制御システムをDIYすることにしました。

## 部品選定
毎度のことながら安くてコスパがいいものを探します。いろんなサイトを調べるだけで楽しいですが、買った後にもっといいのが見つかるのがいつものパターンです。あるいは、すでに購入したのを忘れてたってことも「あるある」です。

### PWM制御冷却ファン
購入した冷却ファンがこれ。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/cooling_fan.jpg)

- 4ピン PWM制御 12V駆動
- 25kHzのPWMでファンが回転します
- 厚さ12mmと非常に薄い(大きさもドッキングステーションとほぼ同じ)
- 回転数が500〜1800rpmと低く静音(ブレード数が多いため風量はあります)
- 安い([AliExpress](https://ja.aliexpress.com/item/1005010050904041.html)で購入)

:::info
安全のため、ファンの裏面にファンガードを取り付けており、5mmほど厚みが増しています。
:::

アルミ筐体に軽く風が当たれば十分なので、低回転でも風量のあるこのファンがぴったりでした。
ドッキングステーションに高さ約30mmの下駄を履かせ、ファンで下から風を送ります。下駄の側面に温度制御用のユニバーサル基板を取り付ける予定です。

### 昇圧型DC-DCコンバータ
冷却ファンは12V駆動ですが、手軽にUSBから給電したい。USB PDを使うのは面倒なので、一般的なUSB 1.x/2.0(5V/500mA)の電圧を12Vまで上げることにしました。選んだのは、`MT3608`を使った昇圧モジュールです。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/mt3608.jpg)

写真のU1が`MT3608`です。青い矩形の右上にある調整ネジを回すと、出力電圧が変わります。

- 入力電圧はDC 2V〜24Vに対応
- USB入力端子付き(モジュールによる)
- 出力電圧は入力電圧〜最大28Vの間で可変
- 出力電流は最大2A
- 変換効率93%
- 安い([Amazon](https://www.amazon.co.jp/mt3608/s?k=mt3608)では1個100円前後)

保険として別のもっと小型の昇圧型DC-DCコンバータも購入したのですが、コイル鳴き[^2]や電力不足で使えませんでした。

### 温度センサー
昔買ったArduinoの開発キットに付いていた`TMP36`を使います。温度に応じた電圧を出力するセンサーです。
マイコンでは、ADC[^3]でこの電圧をデジタル値に変換します。計測誤差を抑えるため、ソフトウェアで複数回の計測値を平均します。

- 25℃のときに0.75Vを出力、50℃のときに1.0Vを出力(線形[^4])
- 10mVで1℃を表すので、**基準電圧の5Vがブレると計測値が安定しない**
- 結構高い([秋月電子](https://akizukidenshi.com/catalog/g/g114188/))


## ハードウェア開発

### 回路設計
回路図は手軽に使える[BSch3V](https://www.suigyodo.com/online/schsoft.htm)で描きました。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/circuit.png)

モジュールごとに回路を分割すると、わかりやすく描くことができました。
論理構造(回路・配線のつながり具合)と物理構造(物理配線)はやはり分けるのがいいですね。

`シリアル通信`、`昇圧モジュール`、`マイコン制御`で利用する抵抗`R`やキャパシタ`C`はデータシートやモジュール説明書の記載にあるとおりに組みました。
`PWMファン`と`温度センサー`の回路は、AIのアドバイスをもとに改良しました(後述)。

### 基板設計
基板は高さを抑えるため横長の構成としました。配線は`BSch3V`のレイヤ機能を使ってお絵かきで設計しました。自分でわかればいいのです。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/circuit_simple.png)

- 対称性や向きを考慮
- なるべく配線が交差しないようなレイアウト
- 小さな領域に詰め込む

:::info
これは改良前の配線図なので、回路図とは一致しません。
:::

### 基板実装
どうやっても配線が交差してしまいます。配線を迂回させたり、裏面に回したり、ジャンパワイヤ[^5]や空中配線、絶縁シートを使ったりと、あの手この手です。一度ハンダ付けすると剥がすのが大変で、見た目も悪くなるので一発で決めたい。何度もシミュレーションしたり、やる気が出ずに先延ばしにしたりで、時間がかかってしまいます。

部品は表側に取り付け、配線は裏側で行います。お絵かきした配線図は表から見たものなので、画像を反転して見ながらハンダ付けしています。

表側

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/universal_board_front.jpg)

- 表はきれいで整然としています
- エッジは面取りしています
- 温度センサーのワイヤを熱収縮チューブできれいにまとめ、取り外し可能としました
- 4ピンのものはGNDと電源を間違わないようにマジックで色を付けています

裏側

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/universal_board_backside.jpg)


- 裏は理想とは程遠い。これが現実です
- AIからの改善案を取り入れてキャパシタ・抵抗の追加＆バイパス手術をした後です
- 配線が交差する部分は絶縁シートで2層にしています


### 最終形態
木製の下駄を履かせ、その側面に完成した温度制御基板を取り付けました。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/side_mounted.jpg)

- ファン制御用のPWM配線
    - 4ピン(回転数取得用端子は未使用)
- 温度センサーケーブル
    - 熱収縮チューブ(3線) 
- シリアル通信用配線
    - 4ピン(電源端子は未使用)
    - その先にUSBシリアル変換器を接続
- USB-Cスロット
    - 5V電源供給

中央の昇圧モジュールで5Vを12Vに昇圧し、ファンに電力供給します。中央やや右にある黒いのがATtiny13Aです。
ATtiny13Aの概要、PWM制御(高速PWM波形生成)、シリアル通信に関する説明は過去の記事をご覧ください。

@[og](https://developer.mamezou-tech.com/blogs/2025/03/28/ir-remote-control-with-attiny13a_epi1/)

@[og](https://developer.mamezou-tech.com/blogs/2025/03/28/ir-remote-control-with-attiny13a_epi2/)


これにドッキングステーションを乗せ、合体(ドッキング)します。これがほんとのドッキングステーションですね😁
温度センサーを筐体に無理やり貼り付けたものが[冒頭の写真](#ds_overview)です。


### ドッキングステーションとの端子接続
ドッキングステーションの裏にある2つのUSB-AポートにUSB-Cにつながる5V電源とUSBシリアル変換器を接続しています。
その他、LANケーブルやPCと接続するThunderbolt、外部モニター2台などが接続されています。

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/ds_backside.jpg)

右上に温度センサーを取り付けています。温度センサーのワイヤ部を[シューグー(靴の補修材)](https://www.shoegoo.co.jp/)で接着させました。接着剤と違い合成ゴムなので多分きれいに剥がせるはずです💦 絶縁シートを使ってセンサー部をアルミボディに密着させています。

中央付近は凹凸があって取り付けられません。「手センサー」(手の感触)では中央と端にあまり温度差を感じなかったので、端っこにしました。



## AI駆動ソフトウェア開発
ソフトウェア開発は全面的にAI(OpenAIのCodexでモデルはGPT-6.2 Astra)にお願いしました。

AGENTS.mdでどのように振る舞ってほしいかを記述しました。内容の一部はネットの情報を参考にしています。

<details>
<summary>AGENTS.md（クリックして全文を表示）</summary>

```markdown:AGENTS.md
# AGENTS.md

## 一般
- 人間が読むことを想定した文章（コメント、コミットメッセージ、プロンプトへの返信など）を書く際は、できるだけ少ない言葉数で済ませてください。
- 言葉一つひとつを慎重に選び、文章量を厳密な最小限に抑えてください。
- 要点を簡潔に述べましょう。「少ないほどよい」のです。
- 最上級表現や称賛は避けてください。
- 「あなたが絶対に正しい」などと言うのはやめてください。
- 冷徹で厳然たる事実を伝えてください。


## 環境
- Codex自身がテストで利用する入出力データの生成は1つ上の階層の `agent_work` フォルダに限定し、テスト用のフォルダで管理する
- backup,reference フォルダにあるファイルは編集や削除をしてはいけません
- マイコンはATtiny13A、1.2MHz、3〜5V駆動、BOD disableとする 
- C,C++で実装する
- シンプルなコードであるほどよい
- データサイズが小さくなるようなコードとする
- 割り込み制御を利用して省電力で動作するコードとする
- 高速に動作するコードとする

## 計画・設計
- コードを追加・削除・修正する場合はどのように行うか、いったんユーザーに確認すること
- 設計は人にとってシンプルであること
- 実装は人にとってシンプルであること
- 堅牢にする場合はその理由をユーザーに示し、適用するか確認する
- 変更の可能性がある値や仕様で定められた値は、意味がわかる名前の定数で表す。
- コードのインデントを最小限に抑えてください。
- 早期のreturnやcontinueを積極的に活用してください。
- 関数名は短く保ちましょう。30文字未満にしてください。
- 機能を実装する際は、変更する行数を可能な限り最小限に抑えるよう努めること。

## コーディングルール
- Arduino APIは利用しない
- main()関数は定義せず、setup()とloop()を実装する
- if, while などは1行の処理でも必ず {} で括る
- 文字コードはUTF-8とする
- 改行コードはCRLFとする
- コード上にリテラル(Magic Number)は使わずにできるだけ定数を利用する
    - その定数の意味が計算や単位の変換などの場合はその式をコメントで表記する
- デバッグ入出力はBasicSerial3ライブラリを利用する
    - このファイルは編集不可とする

## コメント、APIリファレンス
- setup()ではレジスタの設定が難しいので、レジスタの意味や設定もコメントで記述する
- 関数内のまとまった処理ごとにコメントを記述する
- グローバル変数、ローカル変数、関数などに引数や戻り値の説明を記述する
- コメントやAPIの説明が1行の場合は、句点(。)は不要
- コメントやAPIで `()カッコ` を使う場合は `（コメント）` ではなく`(コメント)` を使用する
```

</details>
<br>

AIに頼む前に、ファン制御、シリアル通信、温度計測のコードを自分で個別に書き、回路の動作を確認しました。そこで得た知見を仕様書にまとめ、AIに渡しました。

実際には少しずつ機能を追加していきました。以下が最終版の仕様書です。

<details>
<summary>spec.md（クリックして全文を表示）</summary>

```markdown:spec.md
# PwmFanControl仕様

## ハードウェア仕様
- マイコンはATtiny13Aとする
- マイコンの動作クロックは1.2MHzとする(ヒューズが設定されている)
- 回路は `circuit.png` 参照

## 動作仕様
- PWM制御のTOP値を46(25kHz)とする
- UART通信ができ `<BasicSerial3.h>` を利用する
    - ピンはPB3(2番ピン)を利用し、INとOUTを切り替える
    - 外部からのコマンドを受けて制御を変更できる 
    - 外部からのコマンドを受けて現在の状態を出力できる
- 制御方式には `温度制御方式` と `速度制御方式` がある
- `温度制御方式`はTMP36温度センサーで測った温度が指定した温度に保たれるように、ファンの回転数を調整する
    - 指定可能な温度は20℃から40℃とする
    - 温度センサーの値は電源電圧やPWMによるノイズの影響を大きく受けるため、ADCの値を以下の処理で算出する
        - フリーランニング47回の単純平均を算出し、これを5回実行した値の平均を現在の温度とする
    - PWMのデューティ比は1/TOP値〜TOP値/2までの範囲で制御可能とする
    - ヒステリシス制御とし、ファジーに対応する
    - `温度制御方式` になったときはLEDを長く点灯してから消灯する動作を3回繰り返す
- `速度制御方式`は3つのモードのいずれかを選び、ファンの回転数を設定する
    - `速度制御方式`のモードとPWM制御は以下のとおり(デューティ比は最大で約33%とし、高速回転はさせない)
    - ボタンを押したときは速度制御に切り替わり、モードをラウンドロビンする
    - ボタンを押したとき、モードが切り替わると同時に、どのモードかわかるようにLEDを点滅させる

|モード|説明|PWM制御(OCR0B値)| デューティ比  | LED点滅処理      |
|------|----|----------------|---------------|------------------|
|  0   |微風| 1              |1/TOP値(約2%)  | 長く点灯して消灯 |
|  1   |弱風| 6              |6/TOP値(約15%) | 1回短く点滅      |
|  2   |中風| 15             |15/TOP値(約33%)| 2回短く点滅      |

- マイコンの電源を入れた際の初期状態は `温度制御方式`とし、温度は25℃以下となるように制御する
    - 始動時はデューティ比80%を約3秒保持し、その後約3秒かけて温度制御の範囲まで下げる
    - EEPROMは利用しない

- 間欠動作またはスリープした状態とし、ボタン操作やUART通信が行われたらスリープから復帰して処理を行う


## 通信設定

- 9600bps、8N1 (データ8ビット、パリティなし、ストップ1ビット)
- PB3(2番ピン)を送受信で共用する半二重UART
- ASCIIで1行ずつ送信し、応答を受信してから次の行を送る

入力の行末は LF (`\n`)、CR (`\r`)、CRLF (`\r\n`) のいずれかです。CRLFは2バイトを続けて送ります。応答の行末は LF です。

## コマンド
シリアル通信でのコマンド送受信フォーマット

| 入力 (改行を除く) | 処理 | 応答例 |
| --- | --- | --- |
| `s0` | `速度制御方式`に切り替え、モードを0(微風)とする | `s0\n` |
| `s1` | `速度制御方式`に切り替え、モードを1(弱風)とする | `s1\n` |
| `s2` | `速度制御方式`に切り替え、モードを2(中風)とする | `s2\n` |
| `t24`| `温度制御方式`に切り替え、指定温度以下を保つ。指定温度は20から40の整数で指定する | `t24\n` |
| `1`〜`99` | 47サンプルの平均を指定回数求め、カンマ区切りで返す | `3` → `253,254,253\n` |
| `v<電圧>` | 基準電圧を4500〜5500mVの10進整数で設定する。入力例 `v4500` | `v4500\n` |
| `s` | 現在の制御方式(s, t)とそのときの設定温度またはモードの数字、センサー温度(フリーランニング47回の単純平均を算出し、これを5回実行した値の平均値)、デューティ比(整数%)、基準電圧設定を返す | `s1,253,15%,v4500\n`, `s2,253,33%,v4500\n`, `t28,253,43%,v5050\n` |
| `` | 改行のみの場合、`s` を実行する | `s` と同じ |

再起動後の基準電圧は5000mVとする。範囲外の値、未対応のコマンドには `?\n` を返す。
```

</details>
<br>


ここからは爆速でした。回路図や仕様書の作成に何時間もかけたのに、AIは10分から20分くらいで仕上げてくれたと思います。


```
- ヒステリシス制御とし、ファジーに対応する
```

一番重要な温度制御アルゴリズム[^6]は考えるのが面倒なのであいまいな言葉で丸投げしましたが、なんの文句も言わずに実装しました。

ここで疑問がありました。

**ATtiny13Aのプログラムサイズの上限は1024バイトです。**

<font color="#ff0000">これだけの機能を盛り込むのは不可能だと思っていましたが、どうやって実現したのでしょうか？</font>

最初は約700バイト。機能を追加するたびにサイズが増え、「次で上限を超えるな」と思ったら、案の定コンパイルエラーに。するとAIは、100パターンを超えるテストコードを生成し、コンパイルしてサイズを比べ始めました。

1. 最初は文字列を削減するよう提案され許可しました
1. 次はログ出力の停止を提案され許可しました
1. 次は `static __attribute__((noinline)) void print_temp(uint16_t mv)` などコンパイラに対してインライン展開しないようなコードを生成しました
1. さらに割り算などはシフト演算に変換したり、xを10倍するのに`(x << 3) + (x << 1)`などトリッキーな最適化を実施
1. 最後は様々なところでインラインアセンブラを使用

仕様どおりに動いていますが、ここまで最適化されると、もう自分ではコードが読めません[^7]。実装はAIに任せ、コードの意味をチャットで確認し、変更したいときは仕様書を直すことにしました。


## 温度センサーの計測値安定化対策
最初の回路では、測るたびに温度が数℃ブレてファンを制御できませんでした。そこでAIに相談して以下の対策を行いました。

### ハードウェア面での問題と対策

- PWMファンを回すと基準電圧が下がり、温度センサーの計測値に誤差が生じたため、電源をUSBシリアル変換器から電源容量に余裕のあるUSB電源に変更
- 温度センサーで連続して温度を測っても計測値に3℃以上の差が出る場合があるため、抵抗とセラミックキャパシタを使ったRCローパスフィルタを追加
- PWMファンで高周波ノイズが乗るため、パスコンとしてセラミックキャパシタと電解コンデンサを追加
- PWMファンのGNDを他とは別々の線で配線

### ソフトウェア面での問題と対策
- 基準電圧が下がるとADCで誤差が発生するため、温度計算時に利用する基準電圧を指定可能とした
- フリーランニング(連続変換)方式でADCして単純平均を算出し、これを5回実行した値の平均を現在の温度とした
- PWMファンのデューティ比を最大50%(100%でフル回転)に制限し、電力消費を抑えた


## AI連携によるスマート家電化
モノができたのでさらにAIでいろんなことをやってみます。

### Webベースのシリアル通信ターミナルの開発
シリアル通信の動作確認をするには`Tera Term`のようなターミナルソフトが必要です。しかし、現代のブラウザは、JavaScriptからシリアルポートやUSB・Bluetoothでシリアルをエミュレートするデバイスに直接読み書きできるWeb Serial APIを提供しています。

そこでAIにWebベースのシンプル設定(機能限定)シリアル通信ターミナルサービスを作ってもらいました。`Tera Term`の動作を参考に動作仕様・レイアウト・カーソルの点滅タイミングなど細かく指示しました。仕様書は紛失してしまいましたがガイドも作ってもらったのでこれをもう一度渡せば同じものを作ってくれると思います。

- [リポジトリ](https://github.com/shuji-morimoto/serial-terminal)
- [お試し:Web-Based Serial Communication Terminal(GitHub Pages)](https://shuji-morimoto.github.io/serial-terminal/serial-terminal.html)
    - 利用するにはローカルPCにUSBシリアル変換器等が接続されている必要があります
- [ガイド](https://shuji-morimoto.github.io/serial-terminal/serial-terminal-guide_jp.html)
- [Guide](https://shuji-morimoto.github.io/serial-terminal/serial-terminal-guide.html)


### MCPサーバー化
ChatGPTからファンを制御できるようにMCPサーバーを作ってもらいました。

MCPサーバーの起動方式には主に2種類あります。
|方式|起動方法|特徴|
|--|--|--|
|stdio方式|MCPクライアントが必要に応じて起動|ローカル接続に適している|
|HTTP方式|通常はサーバーを別途起動|常時稼働や複数クライアント接続に適している|

ローカルにあるデバイスに接続するのだからstdio方式一択です。
いろいろと問答を繰り返し、最後に以下を指示しました。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    自然言語で温度設定し、継続自動制御も行いたいです。<br>
    MCP、Skill、常駐プログラム、ATtiny13Aの構成を提案してください。
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    [spec.md](/path/to/spec.md) のコマンドを満たすMCPサーバーをpythonで構築して。<br>
    このとき、入出力はstdioとしてください
  </span>
</p>

できたのがこのPythonスクリプトです。

<details>
<summary>server.py（クリックして全文を表示）</summary>

```python:server.py
"""ATTINY13AのPWMファンを操作するstdio MCPサーバー"""

import argparse
import re
from threading import Lock

from mcp.server import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from serial import EIGHTBITS, PARITY_NONE, STOPBITS_ONE, Serial, SerialException

BAUD_RATE = 9600
UART_TIMEOUT = 3.0  # 秒
MAX_REPLY_BYTES = 99 * (4 + 1)  # 99件 × (温度4文字 + 区切りまたはLF)
COMMAND = re.compile(
    r"s[0-2]?|t(?:[23][0-9]|40)|[1-9][0-9]?|"
    r"v(?:4[5-9][0-9]{2}|5[0-4][0-9]{2}|5500)"
)


def exchange(port: str, payload: bytes, echo: bool) -> str:
    """portにpayloadを送り、echoが有効なら送信分を除いて応答を返す"""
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
            uart.write(payload)  # CRLFも一度の書き込みで送る
            if echo and uart.read(len(payload)) != payload:
                raise ToolError("UARTで送信データのエコーを確認できませんでした")
            reply = uart.read_until(size=MAX_REPLY_BYTES)
    except SerialException as error:
        raise ToolError(f"{port} のUART通信に失敗しました: {error}") from error

    if not reply.endswith(b"\n"):
        raise ToolError("UARTからLFで終わる応答を受信できませんでした")
    try:
        return reply.decode("ascii")
    except UnicodeDecodeError as error:
        raise ToolError("UARTの応答がASCIIではありません") from error


def create_server(port: str, echo: bool) -> MCPServer:
    """portとエコー設定を使うMCPサーバーを返す"""
    server = MCPServer("pwm-fan-control")
    uart_lock = Lock()

    @server.tool(structured_output=False)
    def pwm_fan_control(command: str = "") -> str:
        """ファンにASCIIコマンドを1行送り、末尾のLFを含む応答を返す

        s0〜s2は速度設定、t20〜t40は目標温度(℃)設定、
        1〜99は温度の測定回数、v4500〜v5500は基準電圧(mV)設定。
        sまたは空文字は状態照会。応答のセンサー温度は0.1℃単位。
        行末は省略、LF、CR、CRLFに対応。無効なコマンドの応答は ? とLF。
        """
        body = command.removesuffix("\n").removesuffix("\r")
        if body and not COMMAND.fullmatch(body):
            return "?\n"

        payload = command.encode("ascii")
        if command == body:
            payload += b"\n"

        # 半二重UARTは応答が終わってから次の要求を送る
        with uart_lock:
            return exchange(port, payload, echo)

    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", required=True, help="実機のシリアルポート (例 COM8)")
    parser.add_argument("--echo", action="store_true", help="UARTの送信エコーを除く")
    args = parser.parse_args()
    create_server(args.port, args.echo).run(transport="stdio")
```

</details>
<br>

このスクリプトは正規表現で入力をチェックし、コマンドをマイコンに送ります。自然言語をコマンドに変換するのは呼び出し側です。

次はMCPサーバーの登録です。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    作成したMCPサーバーをChatGPT Desktop版にインストールするには？
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    その手順でChatGPT DesktopのCodexに登録して、<br>
    `pwm_fan_control` でCOM8の状態照会 s が動くところまで確認して
  </span>
</p>

![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/mcp_settings.png)

あっという間にMCPサーバーの作成と登録ができました。


### Skill化
最後に、次の3点をAIに渡し、MCPサーバーの操作手順やルール、ツールの連携方法をSkillにまとめてもらいました。

- 仕様書
- ソースコード
- MCPサーバーのソースコード

<details>
<summary>SKILL.md（クリックして全文を表示）</summary>

```markdown:SKILL.md
---
name: pwm-fan-control
description: ATtiny13AのPWMファンをMCPで操作・監視する。状態照会、微風などの速度切り替え、目標温度・基準電圧の変更、温度とPWM出力の定点記録・グラフ化に使う。
---

# PWMファン制御

MCP `pwm-fan-control` の `pwm_fan_control` に `{"command":"s"}` の形でASCIIコマンドを1行ずつ渡す。
入力の改行は省略でき、応答はLFで終わる。応答を受けてから次のコマンドを送る。

| 種別 | 入力 | 意味 |
| --- | --- | --- |
| 照会 | `s`、空文字、引数省略 | 制御設定、センサー温度、PWMデューティ比、基準電圧の順 |
| 測定 | `1`〜`99` | 温度のみを指定件数、カンマ区切りで取得。各値は47サンプルの平均 |
| 変更 | `s0`、`s1`、`s2` | 速度制御に切り替え。順に微風、弱風、中風 |
| 変更 | `t20`〜`t40` | 温度制御に切り替え。目標は整数℃ |
| 変更 | `v4500`〜`v5500` | 基準電圧を整数mVで設定 |

- 状態応答 `s0,253,2%,v4500\n` は微風、25.3℃、PWM 2%、基準電圧4500mV。
- 温度は符号付き整数を10で割る。先頭が `t24` なら目標24℃。

- 依頼で指定された設定だけ変更する。
- 変更応答は送信コマンドと一致するか確認し、`s` で設定を照合する。
- 微風は `s0` とPWM 2%を確認する。
- `?\n` は拒否。
- 通信エラーや応答不一致で反映が不明な場合は、再送する前に `s` で照会し、確認できた結果を伝える。

定点観測はこのチャット内で `s` を繰り返す。30分間を1分間隔で測る場合は、開始1分後から30分後までの
30枠を基準にし、通信時間を間隔に加えない。

予定時刻、取得時刻、温度(℃)、PWM(%)を記録する。取得失敗や取り逃しは欠測として残し、次の予定枠に進む。
終了時刻または停止指示で終え、同じ時間軸で温度とPWMをグラフ化する。
欠測部分は線を切り、取得件数と欠測件数を添える。
```

</details>
<br>

定点観測に関する説明が追加されていたのが印象的です。事前にMCPサーバーのテストを行っていたのが反映されたようです。


### 自然言語によるファン制御とビジュアライゼーション
あとはChatGPTの独壇場です。音声チャットを使って自然言語で指示し、結果をグラフで表示してもらいました。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    PWMファンコントロールで、現在の状態を教えて
  </span>
</p>
<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    はい、今の状態を見てくるね。
  </span>
</p>

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    今は微風モードです。センサー温度は24.3度、PWM出力は2パーセント、基準電圧は5ボルトです。
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    温度設定を23℃にしてください
  </span>
</p>

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    了解、設定変更するね。
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    定点観測で一分ごとに
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    、温度 と
  </span>
</p>

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    えっと十分で、一分間隔でお願いします。グラフ化するときはPWMと温度を同じグラフで表示してください
  </span>
</p>

ちょっと緊張して言葉が途切れてしまいましたが、全部理解してくれました。

結果がこちらです。

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    了解、10分間で1分ごとに取って、同じグラフにまとめるね。少しかかるから、終わったら知らせるね。
  </span>
</p>


![](/img/blogs/2026/1223_diy-temperature-control-system-using-ai-agent/fan-monitoring.png)

<p align="left">
  <span style="background-color: #EEEEEE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    10回ぶん取れて、欠測はありませんでした。いまグラフを出してるので見てみてください。左が温度で、右がPWM出力です。
  </span>
</p>

グラフがきれいに仕上がっていますし、温度変化とPWM出力の自動制御もいい感じで動いているのが確認できました。


## まとめ
温度制御システムの回路設計・実装は難航しましたが、AIが機能改善・ソフトウェア開発で大きな仕事をしてくれたおかげでやりたいことがすべて実現できました。ありがとう👋

特にありがたいのは、コードを直すとテストやドキュメント、環境も一緒に更新してくれることです。修正漏れが減り、全体の整合性も保てます。
また、不具合分析や情報収集、ドキュメンテーションなど様々な活動も、もはやAIなしでは仕事にならないと感じています。

この先どうなっていくのでしょうか？
「AIは産業革命以来の大変革で、人生で一回あるかないかの経験を享受している」と誰かが言ってたっけ。
楽しみだったり、少し不安な気持ちになったりと、毎日そんなことばかり考えています。

さて、この原稿の誤字脱字チェックをしてもらおっと。


[^1]: Desk Setup:作業のしやすさと見た目の心地よさを両立させる環境作り
[^2]: コイルに電流が流れたとき、磁力や電流の変化によって部品から「ジー」「キーン」といった高音やノイズが聞こえる現象
[^3]: Analog-to-Digital Converter、A/Dコンバータ
[^4]: y = ax + b となる1次式(xが計測された温度、yが出力電圧)で表されます
[^5]: 配線用のケーブルで、絶縁のためPVCで被覆されています
[^6]: ヒステリシス制御:計測値が閾値付近になったとき、ON/OFFが頻繁に発生することを防ぐために幅を持たせる制御方式。ファジー:昔流行りましたね、ファジー制御。「あいまいな」という意味です。
[^7]: ですのでソースコードは公開いたしません。同じことを行えば同じように生成してくれるはずです。
