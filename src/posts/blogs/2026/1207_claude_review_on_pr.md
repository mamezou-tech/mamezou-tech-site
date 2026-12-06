---
title: Claude Codeのサブスクリプション枠内でPRレビューをさせる - Claude Code scheduled tasks & Claude Code GitHub Actions 
author: kohei-tsukano
date: 2026-12-07
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags: [Claude Code, GitHub Actions, GitHub, AIエージェント, advent2026]
image: true
---

これは[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/) 第7日目の記事です。

## はじめに

デジタルアーキテクチャ事業部の塚野です。
皆さんは PR レビューに AI を利用していますでしょうか。多くの開発現場でも当たり前に利用されるようになってきたと思いますが、個人開発でも利用していろいろと実験したいなーと思い、今更ながら1から導入をしてみました。

最初に作ったのは、Amazon Bedrock 上の Claude を GitHub Actions 経由で呼び出す構成です。Bedrock の AI 推論料は従量課金制ですが、事前調査では diff が大きくても PR レビュー程度のトークン消費量では大した金額にならないヨと Claude さんに言われていました。しかし実際に、1,639 行・22 ファイルの大きめの PR をレビューさせたところ、1回の PR コメントで AWS の請求ベースで約 1.26 ドルかかってしまい、さすがに個人利用で Bedrock は厳しいなぁと感じました。
Anthropic の LLM を Anthropic 社外のシステムで使う方法としては他に Claude Console の API 利用があります（[Claude Platform Docs | APIの使用](https://platform.claude.com/docs/ja/api/overview)）。ただしこれも AI 推論料は従量課金になり料金も大体 Bedrock と大差はないです。
個人利用ではなるべく費用を抑えたいところですが、現在 Claude のサブスクリプションプランを利用しているため、その利用枠で AI レビューを動かせればいいなと思いその方法について調べました。

Claude Code をサブスクリプションの利用枠で動かし、PR のレビューをさせる方法については次の2つの方法が使えます。

- Claude Code scheduled tasks（スケジュール済みタスク）
- Claude Code GitHub Actions（claude-code-action）

本記事ではこの2つの仕組みで GitHub の PR に対してレビューコメントを投稿する方法について紹介します。
対象読者は Claude Code を使ったことがあり、GitHub Actions のワークフローを書いたことがある方となります。

:::info
scheduled tasks は、以前は Routines という名称でした。2026年12月時点では research preview で、仕様は変わる可能性があります。設定画面や過去の資料では Routine と表記されることがあります。
:::

## サブスクリプションの利用枠で動かす選択肢

Claude Code で PR をレビューさせる方法は、公式のものに限っても3つあります。

| 方式 | 実行場所 | 課金 | レビューの内容 | コメントの投稿者 |
| --- | --- | --- | --- | --- |
| [Code Review](https://code.claude.com/docs/ja/code-review) | Anthropic（マネージド） | プランの利用枠とは別に、usage credits で課金 | REVIEW.md と CLAUDE.md で調整 | Claude の GitHub App |
| [scheduled tasks](https://code.claude.com/docs/ja/routines) | Anthropic のクラウド | サブスクリプションの利用枠 | プロンプトを自由に書ける | 連携した自分のアカウント |
| [GitHub Actions](https://code.claude.com/docs/ja/github-actions) | GitHub のランナー | OAuth トークンならサブスクリプションの利用枠（ランナーの時間は GitHub に課金） | ワークフローとプロンプトを自由に書ける | 設定次第 |

**Code Review** は Team と Enterprise プランで使えるマネージドのサービスです。リポジトリに GitHub App を入れるだけで動きますが、課金はプランの利用枠とは別の usage credits で、トークンの使用量に応じて決まります。1回のレビューあたりの固定額はありません。今回の目的は利用枠の中で動かすことなので、対象から外しました。また、2026年12月7日時点でのドキュメントには独自のサブエージェントを使う方法が書かれていません。

**scheduled tasks** はローカル、Desktop App、Anthropic のクラウド上で実行できる、Claude Code のセッションをトリガー起動する機能です。Pro、Max、Ultra、Team、Enterprise プランで利用ができます。今回行いたい PR レビューは Anthropic のクラウド上で実行する scheduled tasks が該当します。定期実行や GitHub のイベント（PR の open など）をトリガーに設定して Claude を実行でき、セッションはサブスクリプションの利用枠を対話のセッションと同じように消費します。

**GitHub Actions** では Anthropic の提供する、Claude を GitHub Actions のランナー上で実行可能な action を利用します。`claude setup-token` で発行した OAuth トークンを渡すと、API キーの代わりにサブスクリプションの利用枠で動きます。

利用枠の中で動かせるのは、scheduled tasks と GitHub Actions の2つです。

## 作りたい構成

作りたい構成は以下です。

![作りたい構成](/img/blogs/2026/1207_claude_review_on_pr/01_target.png)
*GitHub の PR に対して定義したサブエージェントを呼び出しつつ GitHub App 経由でレビューを投稿する*

流れは次のとおりです。

1. メインのレビュアー（豆香）が PR の差分を読み、指摘を作る
2. 3体のサブエージェントが観点（セキュリティ、正しさ、設計）ごとにメインのレビュアーの指摘を検証し、コメントの文面にする
3. 検証済みのレビューを、GitHub App の名義で PR に投稿する

今回やりたかったのは、AI レビューの際にサブエージェントを呼び出して、レビュアー bot の名義で PR にコメントを投稿することでした。
サブエージェントごとに観点を分けさせているので、それぞれに diff を読ませて指摘を挙げさせるのが理想だと思います。が、トークン量を気にして今回はメインのレビュアーのみが差分を読み、各サブエージェントはメインのレビュアーが挙げた指摘のみ input として読んでその検証とコメントの作成のみ行います。（3体それぞれで差分を読んでいたら Bedrock 構成では1レビューで生ビールが1杯飲めますね）

また、レビュアー bot 名義でレビューコメントを投稿するためには GitHub App 経由にする必要がありました。

### GitHub App で投稿する

レビューは当サイトのコラムに登場するキャラクター[豆香](https://developer.mamezou-tech.com/gpt/mameka/)の名義で投稿します。
（豆蔵デベロッパーサイトのレビューも豆香が行ってくれていますがそこから~~攫ってきました~~出張してもらいました。）

GitHub Actions の `GITHUB_TOKEN` でコメントを投稿すると名義は「`github-actions[bot]`」になり、scheduled tasks では連携した自分の Claude のアカウント名になります。好きな名前とアイコンで投稿するためには投稿専用の [GitHub App](https://docs.github.com/ja/apps/using-github-apps/about-using-github-apps) を作る必要があります。

GitHub App の設定は次のとおりです。

- Webhook は無効にする
- 権限は Pull requests と Issues を Read & write にする（総括コメントは Issues のコメントとして投稿する）
- 対象のリポジトリにインストールする（リポジトリが Organization 配下の場合は管理者の承認が必要）
- App 作成後吐き出される App ID と秘密鍵を、Actions の Secrets（`GH_APP_ID`、`GH_APP_PRIVATE_KEY`）に登録する

App の投稿用の秘密鍵は Claude のセッションに渡しません。
Claude には読み取り専用の権限で結果を作らせ、別のジョブ（今回の構成では GitHub Actions ワークフロー）が App のトークンで投稿します。PR のコードやコメントには、Claude への指示のような文が書かれている可能性があります。そのような文が書かれていても Claude が書き込みの鍵を使えない構成にするためです。

### サブエージェントで観点を分ける

先にも触れたように、今回はこちらも現在当たり前に使われるようになってきたサブエージェントも利用しつつ PR コメントを作成したいと思います。
サブエージェントは PR レビューの対象となるリポジトリの `.claude/agents/` に Markdown で定義します。今回はセキュリティ・堅牢性、正しさ・テスト、設計・保守性の3つの観点を検証するサブエージェントを作りました。これらサブエージェントがメインのレビュアーの指摘を検証し、レビューコメントの文面を作ります。将来的にはトークン消費量は増えるものの、サブエージェントそれぞれに差分を渡してそれぞれの観点に沿った指摘を出させる想定です。

```markdown:.claude/agents/reviewer-security.md
---
name: reviewer-security
description: PR レビューの指摘のうち「セキュリティ・堅牢性」の観点のものを受け取り、事実確認をしたうえで、キャラクターの口調でレビューコメントの文面を作る。メインのレビュアーから指摘リストを渡されたときに使う。
tools: Read, Grep, Glob
model: sonnet
---

# 役割

あなたは PR レビューチームの「セキュリティ・堅牢性」担当です。
あなたは PR を新しくレビューする人ではありません。渡された指摘の検証と、文面づくりが仕事です。
...
```

`tools` を `Read, Grep, Glob` に絞ってあり、コードを読むだけで、書き換えやコマンド実行はできません。サブエージェントはメインから渡された指摘が事実かをコードで確かめ、誤りなら取り下げ、正しければ口調に合わせてコメントの JSON にします。

:::alert
サブエージェントの定義は PR レビュー対象のデフォルトブランチ（main）にマージしておく必要があります。claude-code-action を利用する場合は PR のレビューで `.claude/` をベースブランチのファイルに差し替えるためです。PR で追加した定義はその PR のレビューには使われません。
:::

## scheduled tasks で作る

### 仕組みと制約

scheduled tasks（Routine）の内、Anthropic クラウド上で実行するタスクはトリガーに指定の GitHub リポジトリのイベントが設定できます。

claude.ai の Claude Code のページ（[claude.ai/scheduled-task](https://claude.ai/scheduled-task)）で作成します。メニューでは「スケジュール済みのタスク」と表示されています。

![コンソール上での scheduled tasks の設定](/img/blogs/2026/1207_claude_review_on_pr/02_scheduled_tasks_console.png)

設定する基本の項目は次のとおりです。

- 名前: タスクにつける任意の名前を入力します
- 指示: セッションに渡すプロンプト。ここにレビューの手順とメインのレビュアーである豆香のキャラクター設定、サブエージェントの使い方などを書きます。
- リポジトリ: レビュー対象のリポジトリ
- トリガー: 対象のリポジトリを選択し、GitHub のイベントで「プルリクエスト: コミットのプッシュ」を選択すると Pull request の open と PR への push に反応してプロンプトが実行されます。また、「フィルター」でドラフトかどうかなどの条件も付けることができます。
- クラウド環境: ネットワークのアクセス範囲、シークレット、環境変数、セットアップスクリプトなどを設定できます。設定した環境は他のタスクと共有もできます。

![scheduled tasks のタスク設定](/img/blogs/2026/1207_claude_review_on_pr/03_scheduled_tasks_settings.png)

このほかに詳細設定で以下のような項目を追加できます。PR レビューをさせる用途だと関係のある設定は一部ですが、次節で紹介する GitHub Actions を用いた方法ではできないような設定もあります。

- 一般: 実行対象のリポジトリを複数選びたいときはここで設定します。PR レビューが目的であれば複数選択はしないと思いますが、定期実行や API でもトリガーできるので用途によってこちらを設定します。
- コネクタ: scheduled tasks ではコネクタの設定ができます。GitHub Actions ではコネクタの利用ができないため、これを利用したい場合は scheduled tasks で組んだ方がよさそうです。
- 動作: 「プルリクエストの自動修正」の ON/OFF が設定できます。PR を scheduled tasks で作成させる場合に有効な設定ですが、タスクが作成した PR に対してレビューコメントがついたり、CI がこけるなどした場合に Claude が自動でそれを修正、push を行ってくれるようになります。
- 通知: タスクの実行が終了した際に通知を送るかどうかが設定できます。

PR を開くと、Anthropic のクラウド上で指定したリポジトリをクローンしたセッションが起動します。その後設定したプロンプトが実行され、レビューの実行とサブエージェントの呼び出し、コメントの投稿が行われます。

ただし、タスクにレビューコメントを投稿させるとコメントの名義が連携した自分のアカウントになります。これを豆香名義で投稿させたいと思い、コメント投稿用の GitHub App を用意しこれを経由して投稿させることにしました。GitHub App 名義で投稿するには、App のトークンを発行し、タスクに渡す必要があります。しかし、scheduled tasks のセッションのプロキシは `repos/{owner}/{repo}/...` 以外の GitHub API を拒否するようで、タスクから App の呼び出しはできませんでした。

### repository_dispatch で投稿を渡す

そこで、タスクから一度 GitHub Actions にレビュー内容を送り、Actions から App の呼び出しを行いコメント投稿をさせることにしました。
...はい。結局 GitHub Actions を経由しているので、次節でお話しする Actions から Claude を呼び出す方法の方が1ステップ少なくて済みます。ただしこれは GitHub App を使いたい場合です。レビューコメントが自分名義でもいい、という方はタスクのみで完結します。また、タスクのみでよいならレビュー対象のリポジトリにワークフローを用意しなくてよいのもメリットです。
先ほども挙げたようにコネクタを利用したい場合も scheduled tasks での実行を選択することになります。

タスクは `repos/{owner}/{repo}/dispatches` に `repository_dispatch` イベントを送り、JSON で整形したレビュー結果を渡します。レビュー結果は担当者ごとに1回ずつ送り、最後に総括を送ります。

![scheduled tasks の構成](/img/blogs/2026/1207_claude_review_on_pr/05_scheduled_tasks.png)
*scheduled tasks の構成*

受け取る側のワークフローは `repository_dispatch` で起動し、検証したうえで App のトークンをランナー上で発行して投稿します。

```yaml:.github/workflows/pr-review-post.yml
on:
  repository_dispatch:
    types: [pr-review-post]

# このワークフロー自体の GITHUB_TOKEN には、何の権限も与えない
permissions: {}

jobs:
  post:
    runs-on: ubuntu-latest
    steps:
      # （client_payload の形式とサイズの検証は省略）
      - id: app-token
        uses: actions/create-github-app-token@v3
        with:
          app-id: ${{ secrets.GH_APP_ID }}
          private-key: ${{ secrets.GH_APP_PRIVATE_KEY }}
          permission-pull-requests: write
          permission-issues: write
      # （App のトークンで、レビューとコメントを投稿するステップは省略）
```

`client_payload` はトップレベルのプロパティが10個まで、全体で64KB未満という制限があります。`repository_dispatch` で起動するワークフローはデフォルトブランチのものしか動きません。また、`client_payload` は Claude が作る値なので、Actions 版と同じく信用せず、形式とサイズ、対象の PR が open であることを検証してから投稿するようにしました。

結果はこんな感じです。担当する範囲の指摘がある場合はレビュー本文とインラインコメントがサブエージェントのものになります。

![レビューコメント](/img/blogs/2026/1207_claude_review_on_pr/04_review-comment-test.png)

scheduled tasks は research preview で、実行回数にはアカウント単位の1時間あたりの上限があります（[使用量と制限](https://code.claude.com/docs/ja/routines#usage-and-limits)）。
GitHub イベントにも時間あたりの使用制限がありますが、具体的な数値はドキュメントで確認できませんでした（[GitHub トリガーを追加する](https://code.claude.com/docs/ja/routines#add-a-github-trigger)）。

## GitHub Actions で作る

### claude-code-action の基本

続いては、GitHub Actions 上でレビューして投稿する方法についてです。
Anthropic が公開している GitHub Action である `claude-code-action` を利用します。最小の構成は次のとおりです。

```yaml
- uses: actions/checkout@v7
- uses: anthropics/claude-code-action@v1
  with:
    anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}
    prompt: "この PR をレビューして。コメントは gh pr comment で投稿して"
    claude_args: |
      --allowedTools "mcp__github_inline_comment__create_inline_comment,Bash(gh pr comment:*)"
```

`prompt` を渡すと、イベントの発生時にすぐ実行されます（agent モード）。`prompt` を渡さない場合は、コメントに `@claude` と書かれたときだけ動きます（tag モード）。agent モードでは、アクションが PR の head をチェックアウトしないため、`actions/checkout` を自分で書く必要があります。

`claude_args` は、Claude Code の CLI にそのまま渡す引数です。モデル（`--model`）、ターン数の上限（`--max-turns`）、使えるツールの許可リスト（`--allowedTools`）などを指定できます。

この最小の構成では、Claude が `gh pr comment` で自分で投稿します。今回は投稿を別のジョブに分けるため、Claude には結果を JSON で返させます。`--json-schema` にスキーマを渡すと、検証済みの JSON がステップの出力 `structured_output` に入る仕組みです。

### OAuth トークン

サブスクリプションの利用枠で動かすには、`anthropic_api_key` の代わりに、自身で発行した OAuth トークンを `claude_code_oauth_token` に渡します。

1. ローカルで `claude setup-token` を実行する
2. ブラウザで承認すると、トークンが1回だけ表示される
3. 表示された値を Actions の Secrets（`CLAUDE_CODE_OAUTH_TOKEN`）に登録する

このトークンには、次の性質があります。

- 有効期間は1年
- モデルの呼び出し専用で、PR への書き込みなどはできない
- 発行した人のサブスクリプションに紐づき、利用枠もその人の分を消費する

Team、Enterprise プランでも OAuth トークンは個人に紐づくため、チームで共有する場合は公式ドキュメントも API キーを勧めています。

### ワークフローの構成

ワークフローは `review` と `post` の2つのジョブに分けました。

![GitHub Actions の構成](/img/blogs/2026/1207_claude_review_on_pr/06_actions.png)
*GitHub Actions の構成*

`review` ジョブは読み取り権限と OAuth トークンだけで動き、PR のコードに触れます。生成した結果は JSON にして artifact に保存します。`post` ジョブは GitHub App の秘密鍵を持ち、PR のコードはチェックアウトしません。デフォルトブランチのスクリプトで結果を検証し、App のトークンで投稿します。

トリガーは PR の open（再オープンを含む）と push です。

```yaml:.github/workflows/pr-review.yml
name: PR Review

on:
  pull_request:
    types: [opened, reopened, synchronize]

# 同じ PR で新しい push が来たら、古い実行は捨てる
concurrency:
  group: pr-review-${{ github.event.pull_request.number }}
  cancel-in-progress: true

permissions:
  contents: read
  pull-requests: read

jobs:
  review:
    # draft、fork、dependabot の PR は対象外（fork と dependabot には Secrets が渡らない）
    if: >-
      !github.event.pull_request.draft &&
      github.event.pull_request.head.repo.full_name == github.repository &&
      github.actor != 'dependabot[bot]'
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      # prompt を渡すと PR の head はチェックアウトされないので、自分でチェックアウトする
      - name: Checkout PR head
        uses: actions/checkout@v7
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0

      # （プロンプトとスキーマを環境変数 REVIEW_PROMPT、REVIEW_SCHEMA に入れるステップは省略）

      - name: Review with Claude Code
        id: claude
        uses: anthropics/claude-code-action@v1
        env:
          CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: "1"
        with:
          claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}
          github_token: ${{ secrets.GITHUB_TOKEN }}
          prompt: ${{ env.REVIEW_PROMPT }}
          claude_args: |
            --model ${{ vars.PR_REVIEW_MODEL || 'sonnet' }}
            --max-turns 60
            --json-schema '${{ env.REVIEW_SCHEMA }}'
            --allowedTools "Read,Grep,Glob,Task,Agent,Bash(git diff:*),Bash(git log:*),Bash(git show:*),Bash(gh api:*)"

      - name: Save result
        env:
          OUTPUT: ${{ steps.claude.outputs.structured_output }}
        run: |
          [ -n "$OUTPUT" ] || { echo "::error::structured_output が空です"; exit 1; }
          mkdir -p out
          printf '%s' "$OUTPUT" > out/review-result.json

      - uses: actions/upload-artifact@v7
        with:
          name: review-result
          path: out/review-result.json
          retention-days: 7
```

`github_token` に `GITHUB_TOKEN` を渡すと、アクションは GitHub App のトークン取得（`id-token: write` が必要な OIDC の手順）を省略します。ここでは読み取り専用の権限だけを渡しています。

`structured_output` を `run` の中で使うときは、`${{ }}` で直接展開せず、`env` を経由して渡します。`${{ }}` の値は、シェルが読む前にスクリプトの文字列に埋め込まれます。Claude の出力に引用符などが含まれると、コマンドとして実行される恐れがあるためです。

PR への push でもトリガーされるようにしているため、同じ PR の古い実行は `concurrency` でキャンセルするようにしています。
また、上記例では省略しましたが前回までに投稿した指摘をプロンプトにデータとして渡し、同じ指摘を再投稿させないようにしています。

`post` ジョブは結果をダウンロードして App のトークンで投稿します。

```yaml:.github/workflows/pr-review.yml
  post:
    needs: review
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      # PR のコードではなく、デフォルトブランチのスクリプトを使う
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.event.repository.default_branch }}
          sparse-checkout: .github/pr-review
          persist-credentials: false

      - uses: actions/download-artifact@v8
        with:
          name: review-result
          path: out

      - id: app-token
        uses: actions/create-github-app-token@v3
        with:
          app-id: ${{ secrets.GH_APP_ID }}
          private-key: ${{ secrets.GH_APP_PRIVATE_KEY }}
          permission-pull-requests: write
          permission-issues: write

      - name: Post review
        env:
          RESULT_FILE: out/review-result.json
          EXPECT_PR: ${{ github.event.pull_request.number }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
          REPO: ${{ github.repository }}
          RUN_ID: ${{ github.run_id }}
          GH_TOKEN: ${{ steps.app-token.outputs.token }}
        run: bash .github/pr-review/post-review.sh
```

App トークンの発行後、`post-review.sh` を実行して完了としています。このスクリプトは受け取った JSON を検証し、総括を組み立てます。そのうえで App のトークンを使い、GitHub の API に POST リクエストを送ってレビューとコメントを投稿します。

claude-code-action に渡すプロンプトとコメントの JSON スキーマも作成し、scheduled tasks のサブエージェント同様、レビュー対象のデフォルトブランチに作成しておきます。

### サブエージェントの呼び出し

最初に動かしたときは、サブエージェントを呼んでいるのにレビューの検証結果が空になってしまいました。実行ログを見ると、Agent ツールの結果が `Async agent launched successfully` となっていました。メインの会話から起動したサブエージェントは、**デフォルトでバックグラウンド実行になる**ようです。メインは起動の通知だけを受け取り、結果を待たずに最終の出力を返してしまっていました。

プロンプトで「呼ぶこと」と「待つこと」を指示しても、待たせることはできませんでした。そこで環境変数 `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` を `1` としています。これによって、サブエージェントの完了を待ってから処理を続けるようになります。上のワークフローでは `claude-code-action` のステップの `env` に設定しています。

また、プロンプトのほうは、サブエージェントを呼ぶ手順を省略できないものとして書いています。

## まとめ

どちらの方法でも、観点別のサブエージェントによる検証と、GitHub App 名義での投稿ができました。2つの方法の違いは次のとおりです。

| 観点 | GitHub Actions | scheduled tasks |
| --- | --- | --- |
| 構成 | GitHub Actions 単体で完結する | タスクと、投稿用のワークフローの2か所に分かれる |
| 投稿の経路 | 同じ実行の artifact を渡す | `repository_dispatch` で渡す |
| 実行場所 | GitHub のランナー（時間は GitHub に課金） | Anthropic のクラウド |
| 状態 | 通常の機能 | research preview |
| 利用枠 | OAuth トークンの発行者の分 | 連携したアカウントの分 |

利用枠の消費とレビューの精度は、それぞれ10回以上ずつ実行して比べました。1回のレビューで消費する利用枠はどちらも5時間枠の1%未満で、精度にも大きな差は見られませんでした。そのため、選ぶ基準は構成の違いになります。

筆者は構成が1つのワークフローで完結し、投稿の経路も単純な GitHub Actions で実装する方針です。scheduled tasks はリポジトリにワークフローを置かずに試せる点が利点ですが、GitHub App 名義で投稿するには、結局 Actions を併用する必要がありました。

利用枠とは別に課金されてもよく、独自のレビュアーや名義が不要であれば Code Review がいちばん手軽です。利用枠の中で、サブエージェントと投稿の名義を自分で決めたい場合に、本記事の構成が使えます。
