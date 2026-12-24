---
title: 自作の駄目コード、AIに「1から作らせる」べきか「引き継がせる」べきか
author: fuma-motoyama
date: 2026-12-25
tags: [生成AI, Claude Code, リファクタリング, 設計, advent2026]
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
---

これは[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/)第25日目の記事です。

## はじめに

趣味で書いたまま放置しているコードはありませんか？

私には、3年前の学生時代に作っていた強化学習用のプログラムがあります。当時は自由奔放にPythonを書いていて、神クラス・スパゲッティコード・密結合・低凝集の、お手本のような駄目コードでした。これを、AIの力＋新卒2年目の力（ほぼいらなかった）で書き直していきます。

AIに直してもらうとして、頼み方は2つあります。

- **作り直し**: 既存のコードは渡さず、1から作ってもらう
- **引き継ぎ**: 既存のコードを渡し、問題を整理したうえで作り直してもらう

今回は、過去に作った**格闘ゲームを強化学習するAIのコード**を上の2通りで直してもらい、どちらが楽で、どちらが良いものになるのか比べます。

:::info
題材は、PC上で動く格闘ゲームをAIに操作させるための環境です。ゲームの名称と固有の情報は伏せます。掲載するコードは、名前を置き換え、一部を省略しています。
:::

## 題材

**格闘ゲームとAIをつなぐ「環境」部分を作ります。**
（元のコードではAI部分も書いてましたが、出来合いのライブラリで置き換えようと思ってます）。

### 強化学習

以下が強化学習の典型的な構成です。AIは環境に行動を送り、環境は報酬を返す。この繰り返しでAIは学習します[^1]。

```mermaid
flowchart LR
    AI["強化学習のAI<br>行動を決める"]
    ENV["環境<br>(今回作る部分)"]
    GAME["格闘ゲーム<br>止まらずに進む"]

    AI -- "1. 行動" --> ENV
    ENV -- "4. 状態・報酬" --> AI
    ENV -- "2. キー入力" --> GAME
    GAME -- "3. 座標、ダメージなど" --> ENV

    style ENV fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```


AIは最初、どの行動が良いのかを知らず、でたらめに動きます。対戦を何度も繰り返し、報酬が増える行動を少しずつ選ぶようになることで、強くなっていきます。

環境は、AIとゲームの間に立ってこのやり取りを仲介します。AIから行動を受け取ると、対応するキー入力をゲームのウィンドウに送ります。キー入力が反映されるのを待ってからゲームのメモリを読み、座標やダメージなどの値を取り出します。そして、KOの有無やダメージの増減から報酬を計算し、状態と一緒にAIへ返します。どちらかがKOされたら対戦を区切り、次の対戦を始められる状態に整えます。


### 環境づくりの難しさ

今回扱うゲームには改造や外部からの操作のための基盤が用意されていません。
状態の読み取りもキー入力も自前で作り込むため、次のような理由で、バグを生まずに書くには少し難しい題材のはずです。

- 読み取った値の意味や更新のタイミングが、どこにも説明されていない
- ゲームは止まってくれないので、「いつ読むか」「何フレーム待つか」で結果が変わる
- 値がおかしくてもエラーは出ず、実際に動かすまで気づきにくい



## 実験

どちらもClaudeにチャットで依頼しました。

- 作り直しでは、最初に目標と実行環境を伝え、この指示から始めます。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    既存のコード無しで1から制作します。はじめに要件定義をします。
  </span>
</p>

- 引き継ぎは、次の指示から始めます。

<p align="right">
  <span style="background-color: #C6F6CE; color: #222; padding: 8px; border-radius: 10px; display: inline-block; text-align: left;">
    既存のコードの問題点の洗い出し→設計の合意→制作の手順で進めます。
  </span>
</p>


| | 作り直し | 引き継ぎ |
|---|---|---|
| モデル | Claude Opus 5.5 | Claude Opus 5.5 |
| 既存のコード | 渡さない | リポジトリごと渡す |
| 参考に渡したもの | 状態の読み取りの見本コード | リポジトリ |
| 最初に作った文書 | 要件定義 | 現状のクラス図と修正方針 |


- 3年前に作ったので、細かい実装はだいぶ忘れた状態で「作り直し」をします。また、「引き継ぎ」作業で得た知識を「作り直し」時に使わないよう、「作り直し」を先に実験します。
- 状態の取得にはゲームの解析の結果が必要です。「作り直し」でこれは行わず事前知識を渡しています。


## 結果

### 手間の比較

| | 作り直し | 引き継ぎ |
|---|---|---|
| AIの作業時間 | 約15分 | 約11分 |
| 人が送ったメッセージ | 8回 | 6回 |
| 実機を動作させた時間 | 約2時間 | 約30秒 |

いずれもひととおり動作するものが短時間で完成しました。
「作り直し」では、KO直後に2回負けた扱いになるバグが見つかりました。再現が難しい（再現できるような環境作りをしていない）ため実機テストの時間がとられました。


### クラス図

- 修正前
- 「作り直し」完成後
- 「引き継ぎ」完成後

のクラス図を順に並べます。

#### 修正前

```mermaid
classDiagram
    direction TB
    class Env_param {
        設定値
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
        使われていない
        +reset()
        +step(action)
    }
    class Env_local {
        AI側のリポジトリにある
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
        キーの定数
    }
    class windbg {
        <<module>>
        Windows APIの呼び出し
    }
    class MemoryBasicInformation {
        +is_readable()
    }
    class defines {
        <<module>>
        型の別名
    }
    class config {
        <<module>>
        読み取り位置の設定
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
        動作のラベル
    }

    Env_param <|-- Env : 設定を継承
    Env_param <|-- Env_dummy : 設定を継承
    Env <|-- Env_local : 足りない処理を追加
    Env *-- ReadMemory : 状態の読み取り
    Env *-- Controller : キー入力
    Env ..> windbg : ゲームの検索
    Env ..> utils : 終了時に名前を戻す
    Env_param ..> utils : 動作の対応表
    Env ..> KeyValue : 行動をキーに変換
    Controller ..> KeyValue
    ReadMemory ..> windbg : 読み出し
    ReadMemory ..> config
    windbg ..> MemoryBasicInformation
    windbg ..> defines
    utils ..> label_csv
    utils ..> windbg

    style Env fill:#FED7D7,stroke:#C53030,stroke-width:3px,color:#222
```

:::info:Claudeによる指摘
- **`Env`が何でもやっている**: 対戦の進行、観測の組み立て、報酬の計算、行動からキーへの変換、メニュー操作、ゲームの検索と接続の6つを、1つのクラスで抱えています。どれを変えるにも`Env`を直すことになり、ゲームを起動しないとテストもできません。
- **設定値を継承で受け取っている**: `Env`は「設定の一種」ではありません。値を使いたいだけなら、継承せずに引数で渡せば済みます。
- **作っただけでは使えない**: `Env`を作ったあとに`get_game_Handles()`を呼んで、初めてゲームにつながります。呼び出す順番を、使う側が覚えておかなければなりません。
- **責務の境界があいまい**: メニュー操作の`TrainingMode_reset()`が、`Env`と`Controller`の両方にあります。さらに、初期配置に戻るまで待つ処理は、AI側で`Env`を継承した`Env_local`にあります。環境の動きを知るのに、2つのリポジトリを読む必要があります。
- **部品の整理もできていない**: `utils`には、動作の対応表を作る処理と、ウィンドウの名前を元に戻す処理が同居しています。使われていない`Env_dummy`も残ったままです。
:::

; ;


<div style="display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-start;">
<div style="flex: 1 1 300px; min-width: 0;">

#### 「作り直し」完成後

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
        座標など
    }
    class win32 {
        <<module>>
        Windows API
    }

    FightEnv *-- Respawn : 復帰待ち
    FightEnv ..> actions : キーに変換
    FightEnv *-- GameClient : 接続
    GameClient ..> GameState : 生成
    GameClient ..> win32

    style FightEnv fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
```

</div>
<div style="flex: 3 1 460px; min-width: 0;">

#### 「引き継ぎ」完成後

```mermaid
%%{init: {"class": {"nodeSpacing": 16, "rankSpacing": 36, "padding": 8}}}%%
classDiagram
    direction TB
    class FightEnv {
        +reset()
        +step(action)
    }
    class FeatureBuilder {
        観測の組み立て
    }
    class reward {
        <<module>>
        報酬の計算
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
        このPCに接続
        +key_down()
        +key_up()
    }
    class RemoteGame {
        別PCに接続
    }
    class GameState {
        <<dataclass>>
        座標など
    }
    class win32 {
        <<module>>
        Windows API
    }
    class utils {
        <<module>>
        動作の番号付け
    }

    FightEnv *-- Game : 接続
    FightEnv ..> actions : キーに変換
    FightEnv ..> reward : 報酬
    FightEnv *-- FeatureBuilder : 観測
    Game <|.. RemoteGame
    Game <|.. GameClient
    GameClient ..> GameState : 生成
    GameClient ..> win32
    FeatureBuilder ..> utils

    style FightEnv fill:#C6F6CE,stroke:#2F855A,stroke-width:3px,color:#222
    style Controller fill:#FEEBC8,stroke:#C05621,color:#222
    style utils fill:#FEEBC8,stroke:#C05621,color:#222
```

</div>
</div>

「作り直し」と「引き継ぎ」でほぼ同じ構成となりました。
（作り直しで自分がある程度正解っぽいのを見てしまったからかも）

違いとしては、「引き継ぎ」側が、
- 元の仕様を守るためのBuilderクラスを作っている
- 「作り直し」側で作り忘れてた、RemoteGame機能（別PCで動くゲームとの接続機能）がついている



## 考察

### 「作り直し」の結果から

- **過去に縛られず、仕様から見直せた**
  - 設計が必要最小限にまとまった
  - 元の実装に無かった、1Pと2Pの同時操作の機能を加えられた
- **渡さなかったものは作られない**
  - 元の実装にはあった、別PCで動くゲームとの接続機能を作っていなかった

1KOで2回死亡判定になるバグの修正はありましたが、雑な指示でほぼ完璧なものが出てきてしまいました（「都度修正が必要になる」みたいな考察を入れたかったのですが）。。。
要件の指示漏れがあったことだけ注意です。


### 「引き継ぎ」の結果から

- **過去の仕様を守った**
  - 元の仕様を守るためにBuilderクラスが加わった
  - 「作り直し」時にひっかかったバグを元の実装はうまいこと回避していて、それを引き継いだ
  - バグも引き継いだ

今回、環境内部の構造や型を守る必要はあまり無いので、元の仕様の維持のためにクラスが増えたのは少し無駄ですね。

実機で連続動作させた時間は、作り直しの約2時間に対し、引き継ぎは約30秒でした。動いていた仕組みをそのまま使えるのは引き継ぎの強みです。

一方で、よく見てみると引き継ぎ側に不具合が見つかりました。キャラクターの動作の種類に番号を振る処理です。

```python
converter = list(set(motion_variable.values()))
motion_variable = {k: converter.index(v) for k, v in motion_variable.items()}
```

Pythonの`set`の並び順は決まっておらず、プロセスを起動するたびに変わりえます[^2]。これではキャラクターの動作のデータは無意味となります。エラーは出ず、ただ弱くなるだけなので、気づきにくい不具合です。




### 全体の結果から

| 作り直しが向く場合 | 引き継ぎが向く場合 |
|---|---|
| 利用者が自分だけで、互換性が要らない | 利用しているコードやデータがほかにある |
| 必要な知識を箇条書きで渡せる | 仕様が文書になく、コードだけが頼り |
| 仕様から見直したい | 細かい機能を落としたくない |

作り直しでは要件の漏れを、引き継ぎでは残ったバグを自分で探すことになります。





## まとめ



**この規模（1000行）だと作り直しでいいです。**

ただ、作り直し側にも過去のゲーム解析の成果を渡しているので、古いプロジェクトが無駄だったわけではないです。作り直しも引き継ぎも、現在/過去の自分が要件をまじめに考えていたかが重要だと思いました。




[^1]: 本来はゲーム部分も環境のうちですが、説明の関係で分離させてます。

[^2]: 文字列のハッシュ値は、既定でプロセスごとにランダム化されます。環境変数`PYTHONHASHSEED`で固定できます。
