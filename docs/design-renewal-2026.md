# デザイン刷新プロジェクト (2026)

ブランチ: `feature/renew-desgin-2026`

## 目的・ゴール

豆蔵デベロッパーサイト（2021/11開設、2026年で5周年）のUIを刷新し、「豆蔵の技術サイトを、次のステージへ進化させる」。デベロッパーサイトサークルの活動の一環として、メンバーの実践的なスキルアップも兼ねる。

- **Must**: 2026年度中にUIを変更し、本番リリースする
- **Better**: UIに関連する改修・改善、新しいバックエンドシステムの検討・構築
- **要件**: ダークモードに対応する

## 対象範囲

- 対象: サイト全体のUI/UX（レイアウト、スタイル、コンポーネント）
- 記事コンテンツ（`src/posts/` 配下）も対象（記事ページの表示・レイアウトを含む）
- 新バックエンドシステムはBetter項目であり、UI刷新の後（2027年3月以降）に検討する

## 現状の方針・決定事項

- 外部のデザイン会社・デザイナーと協働してデザイン案を確定し、フロントエンドを実装する
- プレビュー環境で実装・テストしてから本番ローンチする
- 活動は業務時間外の無理のない範囲で行う
- 進め方（予定）
  1. 2026年9〜10月: 現行サイトの構造把握、プレビュー環境の構築、課題収集と方針策定
  2. 2026年11月〜2027年2月: デザイン案の確定、新UIの実装、プレビュー環境でのテスト、本番ローンチ
  3. 2027年3月以降: バックエンド拡張、運用の自律分散化
- 技術スタック: TypeScript / Deno / Lume / GitHub Actions（Netlifyでデプロイ）
- 活動管理はGitHub Projectで行う

## 開発の進め方（GitHub Spec Kit）

仕様駆動開発ツール [GitHub Spec Kit](https://github.com/github/spec-kit)（`specify` CLI 0.9.5、Claude Code連携）を導入済み。

- 基本の流れ: `/speckit-constitution`（原則）→ `/speckit-specify`（仕様）→ `/speckit-plan`（計画）→ `/speckit-tasks`（タスク）→ `/speckit-implement`（実装）
- 任意: `/speckit-clarify`（仕様の曖昧な点を確認、plan前）、`/speckit-checklist`（plan後）、`/speckit-analyze`（tasks後、implement前）、`/speckit-taskstoissues`（タスクをGitHub Issue化）
- 原則は `.specify/memory/constitution.md`、テンプレートは `.specify/templates/` にある
- `/speckit-specify` は標準設定では `001-xxx` 形式の新しいブランチを作る（設定: `.specify/extensions/git/git-config.yml`）
- `CLAUDE.md` 末尾の `<!-- SPECKIT START -->`〜`<!-- SPECKIT END -->` は `/speckit-plan` 実行時に自動で書き換わるため、手で編集しない

## 変更予定/変更済みのファイル

<!-- 主要な修正対象。tailwind.config.js, src/_includes/layouts/, src/_includes/styles/, src/_components/ など -->

- 変更済み: `.specify/`, `.claude/skills/speckit-*`（Spec Kitの導入）、`CLAUDE.md`（SPECKITマーカーの区間を追記）

---

このプロジェクトが完了したら、このファイルと `CLAUDE.md` 末尾の参照行は削除してよい。
