---
title: 【zsh+fzf】うろ覚えの「あのコマンド」「あのディレクトリ」をあいまい検索で引き当てる
author: kosuke-uematsu
date: 2026-12-01
adventCalendarUrl: https://developer.mamezou-tech.com/events/advent-calendar/2026/
tags: [zsh, fzf, terminal, macOS, 開発環境, advent2026]
image: true
---

これは[豆蔵デベロッパーサイトアドベントカレンダー2026](/events/advent-calendar/2026/) 第1日目の記事です。

## はじめに

社会人になって MacBook を使い始めた当初、ターミナルはほとんど使っていませんでした。いまどこにいて、そのディレクトリに何があるのか。それを確かめながら `cd` と `ls` を繰り返すのが、どうにも面倒だったのです。

コマンドの再実行も同じでした。前に使ったコマンドをもう一度打ちたいだけなのに、矢印キーを連打してもなかなかたどり着けません。

この状況を変えてくれたのが **fzf** です。

これを導入してから、ターミナルの操作が「直線的」になりました。「あの名前のディレクトリに行きたい」「あのとき打ったコマンドをもう一度」という目的を、ほぼ一撃で達成できます。

本記事では、そのための設定を紹介します。

---

## 完成イメージ

先に、設定後に何ができるようになるかを見てください。

### Ctrl+R：過去のコマンドをあいまい検索して実行する

キーワードをうっすら覚えているだけで、矢印キーの探索なしにコマンドを呼び出せます。下の GIF では `conti` と打つだけで、コマンド履歴から `claude --continue` を絞り込んで呼び出しています。

![Ctrl+R で conti と入力し、履歴から claude --continue を呼び出す様子](/img/blogs/2026/1201_fzf-zsh-fuzzy-search/ctrl-r-demo.gif)

### Ctrl+O：過去に移動したディレクトリをあいまい検索してジャンプする

パスを覚えていなくても、名前がうろ覚えなら `cd` と `ls` の紆余曲折なしでたどり着けます。下の GIF では `claude` と打つだけで、過去に訪れた `~/.claude` ディレクトリへジャンプしています。

![Ctrl+O で claude と入力し、~/.claude ディレクトリへジャンプする様子](/img/blogs/2026/1201_fzf-zsh-fuzzy-search/ctrl-o-demo.gif)

---

## 前提環境

本記事は以下の環境で動作を確認しています。

| 項目           | バージョン                          |
| -------------- | ----------------------------------- |
| OS             | macOS 27.2.1                        |
| シェル         | zsh 5.9                             |
| パッケージ管理 | Homebrew 7.0.17（インストール済み） |

macOS は Catalina（10.15）以降、デフォルトシェルが zsh です（[Apple 公式サポート](https://support.apple.com/en-us/HT208050)）。いま使っているシェルとそのバージョンは、次のコマンドで確認できます。

```zsh
echo $ZSH_VERSION
```

zsh 上で実行すると、`5.9` のようにバージョンが表示されます。何も表示されない場合は、bash など zsh 以外のシェルで動いている可能性があります。

---

## 設定の全体像

設定は次の 3 ステップです。

| ステップ | 内容                                   | 得られるもの                                   |
| -------- | -------------------------------------- | ---------------------------------------------- |
| 1        | fzf をインストールする                 | あいまい検索の UI                              |
| 2        | fzf のシェル統合を有効にする           | Ctrl+R / Ctrl+T / Alt+C                        |
| 3        | zsh の `cdr` と fzf をつなぐ関数を書く | Ctrl+O（過去に移動したディレクトリへジャンプ） |

ステップ 2 だけでも Ctrl+R は使えるようになります。ただし fzf 標準の Alt+C が検索するのは「カレントディレクトリ配下」だけです。「過去に移動したディレクトリ」を横断して探すには、ステップ 3 で zsh の `cdr` と組み合わせる必要があります。

---

## ステップ 1：fzf をインストールする

Homebrew でインストールします。

```zsh
brew install fzf
```

---

## ステップ 2：fzf のシェル統合を有効にする

`~/.zshrc` に以下を追記します。

```zsh
# fzf シェル統合（Ctrl+R: 履歴検索, Ctrl+T: ファイル検索, Alt+C: ディレクトリ移動）
export FZF_CTRL_R_OPTS="--reverse"
source <(fzf --zsh)
```

それぞれの行の意味は次のとおりです。

**`export FZF_CTRL_R_OPTS="--reverse"`**

Ctrl+R で履歴検索を起動したときに fzf へ渡すオプションです。`--reverse` を付けると、入力欄が上、候補がその下へ並ぶレイアウトになります。fzf のデフォルトは入力欄が下にある表示なので、上から自然に読めるよう反転させています。好みの問題なので、不要なら省略して構いません。

**`source <(fzf --zsh)`**

`fzf --zsh` は、fzf を zsh に統合するためのスクリプト（キーバインドと補完の定義）を出力するコマンドです。その出力を `source` で現在のシェルに読み込むと、以下のキーバインドが有効になります。なお[公式リリースノート](https://github.com/junegunn/fzf/releases/tag/0.48.0)では `eval "$(fzf --zsh)"` と案内されており、どちらを使っても構いません。

| キーバインド | 機能                                             |
| ------------ | ------------------------------------------------ |
| **Ctrl+R**   | コマンド履歴をあいまい検索                       |
| **Ctrl+T**   | カレントディレクトリ配下のファイルをあいまい検索 |
| **Alt+C**    | カレントディレクトリ配下のディレクトリに移動     |

:::info:fzf のバージョンに注意
`--zsh` フラグは [fzf v0.48.0](https://github.com/junegunn/fzf/releases/tag/0.48.0) で追加されました。それより古いバージョンでは `fzf --zsh` 自体が使えません。その場合は `~/.fzf.zsh` や `key-bindings.zsh` + `completion.zsh` といった個別のスクリプトを読み込む必要があります。
:::

:::alert:macOS で Alt+C が効かないとき
macOS のターミナルでは、初期設定のままだと Option キーが Alt（メタキー）として扱われません。Option+C を押すと `ç` が入力されるだけで、fzf は起動しません。Terminal.app なら「設定 > プロファイル > キーボード」の「Option キーをメタキーとして使用」を有効にしてください。iTerm2 なら「Settings > Profiles > Keys」で Option キーを `Esc+` に設定します。
:::

各オプションやキーバインドの詳細は、fzf 公式のドキュメントを参照ください。

- [fzf README - Setting up shell integration](https://github.com/junegunn/fzf#setting-up-shell-integration)
- [fzf README - Key bindings for command-line](https://github.com/junegunn/fzf#key-bindings-for-command-line)（`FZF_CTRL_R_OPTS` など）

---

## ステップ 3：ディレクトリ履歴を fzf で検索する（cdr + Ctrl+O）

`~/.zshrc` に以下を追記します。cdr の有効化と fzf 連携の構成は、[zshでfzfを使ってコマンドと移動履歴を検索する](https://zenn.dev/nokogiri/articles/ec99e40df54555)を参考にしました。

```zsh
# --- 前半：最近移動したディレクトリを記録する（cdr） ---
# cdr は zsh 4.3.11+ に標準同梱。macOS の zsh なら常に利用できる。
autoload -Uz chpwd_recent_dirs cdr add-zsh-hook
add-zsh-hook chpwd chpwd_recent_dirs

zstyle ':chpwd:*' recent-dirs-max 1000
zstyle ':chpwd:*' recent-dirs-file "${XDG_CACHE_HOME:-$HOME/.cache}/chpwd-recent-dirs"

# --- 後半：履歴を fzf で絞り込んで cd する（Ctrl+O） ---
function fzf-cdr() {
  # cdr -l は「番号␣␣~省略パス」を出力するので、先頭の番号を除いてパスだけ取り出す
  local selected
  selected=$(cdr -l | sed -e 's/^[[:digit:]]*[[:blank:]]*//' | fzf --reverse --query "$LBUFFER") || return

  if [[ -z $selected ]]; then
    zle reset-prompt
    return
  fi

  # 先頭の ~ を $HOME に展開し、空白を含むパスでも壊れないようクオートする
  local dir=${selected/#\~/$HOME}
  BUFFER="cd -- ${(q)dir}"
  zle accept-line
}
zle -N fzf-cdr
bindkey '^o' fzf-cdr
```

コード内のコメントのとおり、前半と後半に分けて見ていきます。

### 前半：最近移動したディレクトリを記録する（cdr）

`cdr` は、過去に移動した作業ディレクトリへ戻るための zsh 標準の関数です。履歴は自動で記録され、最近のものから順に並びます。

**`autoload -Uz chpwd_recent_dirs cdr add-zsh-hook`**

必要な関数を、遅延ロード（使われた時点で読み込む）の対象として登録します。`-U` はエイリアス展開の抑制です。関数を読み込むときに、利用者の定義したエイリアスが関数本体へ紛れ込むのを防ぎます。`-z` は zsh スタイルでのロードです。環境の `KSH_AUTOLOAD` 設定に左右されず、zsh スタイルを強制します。

**`add-zsh-hook chpwd chpwd_recent_dirs`**

ディレクトリ移動時に発火するフック `chpwd` へ、`chpwd_recent_dirs` を紐付けます。**これで `cd` するたびに、移動先が履歴へ自動記録されます。** ここが履歴を貯める心臓部です。

**`zstyle ':chpwd:*' recent-dirs-max 1000`**

履歴の保存件数です。デフォルトは 20 件なので、多めの 1000 件に増やしています。

**`zstyle ':chpwd:*' recent-dirs-file ...`**

履歴の保存先ファイルです。デフォルトは `~/.chpwd-recent-dirs` です。ホームディレクトリが散らからないよう、`~/.cache/` 配下に寄せています。`XDG_CACHE_HOME` が設定済みなら、そちらを優先します。

:::column:古い zsh を対象にする場合
ここではあえて、zsh のバージョンチェックで囲っていません。本記事が前提とする macOS 標準の zsh（5.x）では、`cdr` が常に利用できるためです。古い zsh も対象にするなら、`autoload -Uz is-at-least; if is-at-least 4.3.11; then ... fi` で囲む方法があります。
:::

### 後半：履歴を fzf で絞り込んで cd する（Ctrl+O）

関数 `fzf-cdr` の処理を順に見ていきます。

**1. 履歴を fzf に渡して 1 件選ぶ**

```zsh
selected=$(cdr -l | sed -e 's/^[[:digit:]]*[[:blank:]]*//' | fzf --reverse --query "$LBUFFER") || return
```

この 1 行が処理の核です。

1. `cdr -l` で、履歴を「番号 + ディレクトリ」の形で一覧出力する（例：`1    ~/work/project`）
2. `sed` で**行頭の番号と空白を削除**し、ディレクトリのパスだけを残す
3. 残ったパスの一覧を `fzf` に渡して、あいまい検索する

`--query "$LBUFFER"` は、コマンドラインに入力中の文字列を初期検索ワードとして fzf へ引き継ぐ指定です。選んだパスが `selected` に入ります。Esc で fzf を抜けた場合は、`|| return` で何もせず終了します。

:::alert:local の宣言と代入を 1 行にまとめない
`local selected` の宣言と `selected=$(...)` の代入は、**意図的に 2 行に分けています**。`local selected=$(...)` と 1 行にまとめると、終了ステータスが `local` 自身の成功（`0`）に化けてしまいます。すると fzf をキャンセルしたときの非ゼロステータスを拾えず、`|| return` が効きません。
:::

**2. 何も選ばなかったときはプロンプトを描き直して終わる**

`selected` が空なら、`zle reset-prompt` でプロンプトを描き直すだけにして return します。

**3. 選んだパスへ cd するコマンドを組み立てて実行する**

```zsh
local dir=${selected/#\~/$HOME}
BUFFER="cd -- ${(q)dir}"
zle accept-line
```

`cdr -l` の出力は `~` の省略形です。しかし、**変数に入った `~` は自動ではチルダ展開されません**。そこで `${selected/#\~/$HOME}` で先頭の `~` を `$HOME` に置き換え、実体のパスにしています。

`${(q)dir}` は、空白や記号を含むパスでも 1 つの引数として安全に渡すためのクオートです。`cd --` の `--` は、`-` で始まる名前のディレクトリをオプションと誤認させないための区切りです。

最後の `zle accept-line` は、組み立てた `BUFFER`（コマンドライン）を **Enter を押したかのように実行**します。実行したコマンドは、コマンド履歴にも残ります。

:::stop:空白を含むパスに注意
単純に `BUFFER="cd $selected"` と書くと、`~/space dir/sub` のような**空白を含むパスで `cd` が失敗します**。`cd` の引数が `~/space` と `dir/sub` の 2 つに割れてしまうためです。macOS には iCloud Drive の `Mobile Documents` など、空白を含むパスが多いので実害があります。上記のように `~` を `$HOME` に展開してから `${(q)dir}` でクオートすれば、空白を含むパスでも正しく `cd` できます。
:::

**4. ウィジェットとして登録し、Ctrl+O に割り当てる**

`zle -N fzf-cdr` で作った関数を ZLE ウィジェットとして登録し、`bindkey '^o' fzf-cdr` で **Ctrl+O** に割り当てます。

ここまでの `cdr` / `zstyle` / `autoload` の仕様は、zsh 公式マニュアルの以下の項目に記載されています。

- [User Contributions - Remembering Recent Directories](https://zsh.sourceforge.io/Doc/Release/User-Contributions.html#Remembering-Recent-Directories)：`cdr` などの各設定と、公式の導入手順（Installation の項）
- [Shell Builtin Commands](https://zsh.sourceforge.io/Doc/Release/Shell-Builtin-Commands.html)：`autoload` の `-U` / `-z` フラグの意味

---

## 設定を反映して動作を確かめる

設定を反映させます。

```zsh
source ~/.zshrc
```

反映後、以下を試してみてください。

| キーバインド | 起きること                                                  |
| ------------ | ----------------------------------------------------------- |
| **Ctrl+R**   | fzf の絞り込み画面が起動し、コマンド履歴を検索できる        |
| **Ctrl+O**   | 過去に移動したディレクトリを fzf で絞り込み、ジャンプできる |

:::info
Ctrl+O の候補は、設定を反映した**あとに** `cd` したディレクトリから貯まっていきます。設定直後は候補がほとんど出ませんが、普段どおり作業していれば自然に増えていきます。
:::

---

## まとめ

本記事では、zsh と fzf を組み合わせて、うろ覚えのコマンドやディレクトリにたどり着く設定を紹介しました。

- **Ctrl+R**：fzf のシェル統合を有効にするだけで、コマンド履歴をあいまい検索できる
- **Ctrl+O**：zsh の `cdr` で移動履歴を貯め、fzf で絞り込む関数を書くと、過去に移動したディレクトリへジャンプできる

どちらも `~/.zshrc` に数行から十数行を追記するだけです。`cd` と `ls` の往復や矢印キーの連打に疲れているなら、ぜひ試してみてください。

---

## 参考

- [junegunn/fzf - GitHub](https://github.com/junegunn/fzf)
- [zshでfzfを使ってコマンドと移動履歴を検索する - Zenn](https://zenn.dev/nokogiri/articles/ec99e40df54555)（cdr + fzf の設定を参考にしました）
- [zsh: User Contributions - Remembering Recent Directories](https://zsh.sourceforge.io/Doc/Release/User-Contributions.html#Remembering-Recent-Directories)（`cdr` / `zstyle` の公式ドキュメント）
