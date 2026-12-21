---
title: Google WorkspaceでつくるGeminiスキル共有の仕組み
author: akihiro-ishida
date: 2026-12-24
tags: [Gemini, Agent Skills, GAS, Google Workspace, 生成AI, advent2026]
image: true
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
---

これは[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/)第24日目の記事です。

## はじめに

アジャイルグループの石田です。

今年のアドベントカレンダーでは、12/15に石原さんが『[生成AIの「スキル」のすすめ — Claude Codeでいろんな作り方を試してみた](/blogs/2026/12/15/why-and-how-to-build-agent-skills/)』を公開してくださいました。スキルは、今の生成AIを使いこなす上で欠かせない仕組みになっています。

石原さんの記事では主にエンジニア向けのClaude Codeが取り上げられていましたが、私はスクラムマスターという立場上、非エンジニアも含めたプロジェクト全体でAI活用を考える機会が多くあります。そのような環境では、普段から使っているGoogle Workspace上のGeminiの方が身近な存在です。

もちろんGeminiでもスキルは作れますが、便利なスキルほど個人や一部チームにとどまりがちです。プロジェクト全体の資産として積み上げられないという課題は、私の現場でも感じていました。

そこで今回は、GeminiのスキルをGoogle Workspaceだけで共有・資産化するための仕組みを作ってみました。構築用のGitHubリポジトリとサンプルサイトも公開していますので、あわせてご紹介します。

- GitHubリポジトリ：[mamezou-ishida/gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal)（MITライセンス）
- サンプルサイト（デモポータル）：[Geminiスキル共有ポータル（サンプル）](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec)

## GeminiアプリとGemini in Chromeのスキル、チーム共有の課題

Google Workspaceを利用している現場で身近なGeminiのスキルは、大きく「Geminiアプリ」と「Gemini in Chrome」の2つに分けられます。
Geminiアプリのスキルは[gemini.google.com](https://gemini.google.com/)上で利用でき、共有リンクからインストールして使えるのが特徴です。
一方、Gemini in Chromeのスキルはブラウザのサイドパネルで利用するもので、開いているページを参照しながら作業したい場面に向いています。こちらはプロンプトをブラウザ側へ登録して使います。

どちらも個人で使う分にはとても手軽ですが、各自の個人管理に任せたままチームやプロジェクトで共有しようとすると、いくつか課題が見えてきます。

まず、誰がどんなスキルを持っているのか分かりません。便利なスキルが作られても個人の手元に閉じたままとなり、他のメンバーへ横展開されず属人化してしまいます。

また共有をメンバーに完全に任せてしまうと、プロンプト本文や出力イメージ、参照資料に顧客情報や個人情報が含まれる恐れもあり、全体のガバナンスを保てなくなってしまいます。

エンジニアだけであればGitリポジトリでスキルを管理するのも有効な手段です。ただ、非エンジニアも含めたプロジェクト全体で運用する場合、Git操作のハードルは無視できません。
そこで今回は、メンバー全員が普段から使い慣れているGoogle Workspaceだけで完結する仕組みにしました。

## 「Geminiスキル共有ポータル」の概要と基本機能

今回公開した仕組みは、Googleドライブ（共有ドライブ）・Googleフォーム・スプレッドシート・Google Chat・GASの5つだけで構成されています。全体の運用フローは次のとおりです。

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 280}}}%%
flowchart LR
  A["メンバーが<br/>スキルを作成"] --> B["Googleフォーム<br/>スキル化申請"]
  B --> C["公式スキル台帳<br/>に蓄積<br/>(Sheets)"]
  C -->|"フォーム送信<br/>（GASトリガー）"| D["Google Chatへ<br/>自動通知"]
  D --> E["AI推進チームが<br/>レビュー・<br/>機密情報確認"]
  E -->|"ステータスを<br/>「公開」に変更"| C
  C -->|"自動連携"| F["GAS Webアプリ<br/>公式スキル<br/>ポータル"]
  F --> G["検索・導入<br/>（アプリ遷移 /<br/>コピー）"]
```

ここからは、各機能の概要を紹介します。詳しい項目定義やフォルダ運用などの細かな仕様については、[gemini-skills-portalのREADME](https://github.com/mamezou-ishida/gemini-skills-portal#readme)を参照してください。

### 共有ドライブ格納フォルダ

スキルZIPや参照資料を一元管理するため、共有ドライブ配下に用途別のフォルダ一式を用意します。個人のマイドライブにファイルを置かずに済むため、メンバーの異動や退職で資料へアクセスできなくなる事態を防げます。

```text
Geminiスキル共有/
├── Gemini公式スキル台帳             # スプレッドシート（setup実行時に自動移動）
├── Gemini公式スキル化 申請フォーム   # Googleフォーム（setup実行時に自動移動）
├── 00_レビュー待ち/                  # 申請者がレビュー前のスキルZIP・参照資料を一時格納
├── 01_スキルZIP（Geminiアプリ用）/   # 承認後、AI推進担当がスキルZIPをここへ移動
└── 02_参照資料/                      # 承認後、AI推進担当が参照資料をここへ移動
```

### 公式スキル化申請フォーム

プロジェクトの公式スキルとして登録したい場合は、Googleフォームから申請を受け付けます。用意している項目は以下の12個です。

- 作成者名（必須）
- 所属チーム・部署（必須）
- スキルの種類（必須）
- スキルの名称（必須）
- カテゴリ（必須）
- 用途・解決したい課題（必須）
- プロンプト本文（必須）
- スキル共有リンク（Geminiアプリ用・任意）
- 出力イメージ（任意）
- 参照資料のURL（任意）
- 備考（任意）
- 申請前の確認事項（必須）

各形式や確認チェック項目の詳細はリポジトリにまとめています。

### 公式スキル台帳とGoogle Chat通知

フォームの回答はスプレッドシートの公式スキル台帳へ自動で蓄積されます。あわせてGASのフォーム送信トリガーが動き、Google Chatへ通知が飛ぶ仕組みです。申請に気づかないまま放置されたり、レビューが漏れたりするのを防げます。なお、Chat通知は任意設定のため、利用するにはIncoming Webhookの発行と登録が必要です。

### レビュー・承認フロー

申請が届いたら、AI推進チームがプロンプト本文や出力イメージ、参照資料に機密情報や個人情報が含まれていないかを確認します。問題がなければ、台帳の公開ステータスを「公開」に切り替えるだけでポータルサイトへ反映されます。

### スキル共有ポータルサイト

GASのWebアプリとして動作するポータルサイトでは、台帳で「公開」になっているスキルだけが自動表示されます。メンバーはキーワード検索や絞り込みで目的のスキルを探し、ボタン1つでインストール画面へ遷移したり、プロンプトをコピーしたりして使い始められます。

実際の画面や使い勝手は、[Geminiスキル共有ポータル（サンプル）](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec)から確認できます。なお、サンプルデータを使用しているため、ZIPファイルなどは配置されておらず、実際のスキル追加はできません。

## 自分の環境への導入

ここまで紹介した仕組みは、[gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal)のコードを使えば、ご自身のGoogle Workspaceや個人Googleアカウント上に構築できます。初期セットアップを1回実行すると、フォルダ構成・申請フォーム・公式スキル台帳・通知トリガーが一式そろうようになっています。ただし、格納先を未指定にした場合や個人アカウントではマイドライブ配下に作成されるため、共有ドライブで運用するには対応するGoogle Workspace環境と権限が必要です。あわせて、ポータルサイトの公開にはWebアプリのデプロイ、Chat通知にはWebhookの登録を別途行います。

導入方法は2パターン用意しており、`clasp`を使ってCLIからセットアップする方法のほか、Node.jsを使わずブラウザ上だけでコピペ導入する手動手順にも対応しています。そのため、普段CLIを触らない方でも無理なく試せます。

ポータルサイトのタイトルやカテゴリ一覧、共有ドライブの格納先フォルダIDなどは、`src/Config.gs`の設定を書き換えるだけで調整できます。具体的なセットアップコマンドやデプロイ手順については、[gemini-skills-portalのREADME](https://github.com/mamezou-ishida/gemini-skills-portal#readme)を参照してください。

## 作るときに選んだ技術・ツール

### Google Workspace StudioではなくGASを選んだ理由

フォーム送信時の通知などの自動化手段としては、Google Workspace Studioも候補として検討しました。
ただ、プロジェクト全体で継続的に運用する基盤であることを考えると、何より安定性を重視したいところです。
その結果、慣れ親しんでいて挙動も把握しやすいGASを採用するのが一番という結論になりました。

### 実装にはGoogleのAntigravityを活用

ポータルサイト（Webアプリ）やセットアップ処理の実装には、GoogleのAntigravityを活用しました。
本職は開発エンジニアではありませんが、AIと相談しながら進めたおかげで、Google Workspace完結の仕組み一式を形にできました。
AI活用をチームへ広めるための基盤づくり自体にもAIを使うのは、なかなか面白い体験でした。

## おわりに

今回は、Google Workspaceだけで完結するGeminiスキル共有の仕組みを紹介しました。
申請の入口をフォームでそろえ、レビューと公開管理の体制を整えています。
さらにポータルサイトから気軽に探して使えるようにすることで、個人の便利技をプロジェクト資産として積み上げやすくなりました。

「Git管理はハードルが高いけれど、チーム全体でスキルを共有したい」という現場の参考になれば幸いです。
詳しい仕様や導入手順はリポジトリにまとめていますので、興味のある方はぜひ試してみてください。

- GitHubリポジトリ：[mamezou-ishida/gemini-skills-portal](https://github.com/mamezou-ishida/gemini-skills-portal)（MITライセンス）
- サンプルサイト（デモポータル）：[Geminiスキル共有ポータル（サンプル）](https://script.google.com/a/macros/mamezou.com/s/AKfycbwg3kzW0-tMGhhwB3jGO9w1TMPlnCYmjqVjvjXuoabJ8VHLsM0PFH_-L8I5zcVEgO_j/exec)

今後は、実際にどのスキルがよく使われているかの把握や、古くなったスキルの定期的な棚卸しなど、公開した後の運用改善にも取り組んでいきたいと考えています。
