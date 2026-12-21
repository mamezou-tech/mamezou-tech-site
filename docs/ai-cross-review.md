# AI エージェントによる相互レビューの手順

Claude Code が作った成果物を、別の AI エージェント（agy = Antigravity CLI）にレビューしてもらう手順。
constitution の「開発の進め方」にある、別の AI エージェントによるレビュー（SHOULD）を行うための具体的な手順をまとめる。

- 向き: Claude Code の成果物を agy がレビューする（逆向きは行わない）
- 強さ: SHOULD。行わなかった場合は、その理由をレビュー記録に残す

## レビューするタイミングと対象

| # | タイミング | 対象 | 記録ファイル |
|---|------------|------|--------------|
| 1 | `/speckit-specify` の後（`/speckit-clarify` の前） | `spec.md` | `specs/<feature>/reviews/01-spec.md` |
| 2 | `/speckit-plan` の後 | `plan.md`、`research.md`、`data-model.md`、`quickstart.md`、`contracts/` | `specs/<feature>/reviews/02-plan.md` |
| 3 | `/speckit-tasks` の後（`/speckit-analyze` に加えて行う） | `tasks.md` | `specs/<feature>/reviews/03-tasks.md` |
| 4 | `/speckit-implement` の後（PR を作る前） | ベースブランチとの差分 | `specs/<feature>/reviews/04-implement.md` |

## 実行方法

agy をリポジトリのルートで、ファイルを書き換えない plan モードと非対話モード（`-p`）で実行する。

```sh
agy --mode plan -p "$(cat <<'EOF'
あなたはレビュアーです。ファイルは変更せず、指摘だけを日本語で返してください。

レビュー対象: specs/<feature>/spec.md
判断基準: .specify/memory/constitution.md の各原則、および CLAUDE.md

次の観点で問題点を挙げてください。
- constitution の原則に反している点
- 要件の抜け・矛盾・曖昧さ（テストできない書き方を含む）
- 見落としているエッジケースや影響範囲
- より単純な代替案

指摘ごとに「重要度（高/中/低）」「該当箇所」「問題」「提案」を書いてください。
問題がなければ「指摘なし」と書いてください。
EOF
)"
```

タイミングごとに「レビュー対象」を差し替える。implement 後は、対象を
「`git diff <ベースブランチ>...HEAD` の差分」とし、観点に「バグ」「テストの不足」を加える。

## 記録の書き方

各記録ファイルには次を残す。

```markdown
# agy レビュー: <タイミング>

- 実行日: YYYY-MM-DD
- 対象: <ファイルや差分の範囲>

## agy の指摘（原文）

<agy の出力をそのまま貼る>

## 対応

| # | 指摘の要約 | 対応（採用/見送り） | 理由・対応内容 |
|---|------------|---------------------|----------------|
```

- 指摘を採用するか見送るかは、人（作業者）が決める。Claude Code は対応案を提案するだけにとどめる。
- レビューを行わなかった場合は、記録ファイルに「未実施」と書き、その理由を残す。
