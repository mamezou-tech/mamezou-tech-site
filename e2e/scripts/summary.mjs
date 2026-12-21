// Playwright の JSON レポート（e2e/results.json）を集計し、GitHub Actions のジョブの要約に書き出す。
// 使い方: e2e/ で `node scripts/summary.mjs`（GITHUB_STEP_SUMMARY がなければ標準出力に書く）
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const reportPath = new URL("../results.json", import.meta.url);
const summaryPath = process.env.GITHUB_STEP_SUMMARY;

function write(markdown) {
  if (summaryPath) appendFileSync(summaryPath, `${markdown}\n`);
  else console.log(markdown);
}

if (!existsSync(reportPath)) {
  write([
    "## Playwright の結果",
    "",
    "⚠️ テストを実行していません（ビルドや依存のインストールの失敗など）。ジョブのログを確認してください。",
  ].join("\n"));
  process.exit(0);
}

let report;
try {
  report = JSON.parse(readFileSync(reportPath, "utf8"));
} catch (error) {
  write(`## Playwright の結果\n\n⚠️ results.json を読み取れませんでした（${error.message}）。ジョブのログを確認してください。`);
  process.exit(0);
}
const stats = report.stats ?? {};
// テストの実行前に起きたエラー（設定の誤り、サーバーの起動失敗、test.only の混入など）
const globalErrors = (report.errors ?? []).map((e) => (e.message ?? String(e)).split("\n")[0]);

/** 失敗・不安定なテストを集める */
const failed = [];
const flaky = [];
function walk(suite, titles) {
  const path = suite.title ? [...titles, suite.title] : titles;
  for (const spec of suite.specs ?? []) {
    for (const t of spec.tests ?? []) {
      const name = `[${t.projectName}] ${[...path, spec.title].join(" › ")}`;
      if (t.status === "unexpected") failed.push(name);
      if (t.status === "flaky") flaky.push(name);
    }
  }
  for (const child of suite.suites ?? []) walk(child, path);
}
for (const suite of report.suites ?? []) walk(suite, []);

const lines = [
  "## Playwright の結果",
  "",
  "| 成功 | 失敗 | 不安定（やり直しで成功） | スキップ |",
  "|-----:|-----:|-----:|-----:|",
  `| ${stats.expected ?? 0} | ${stats.unexpected ?? 0} | ${stats.flaky ?? 0} | ${stats.skipped ?? 0} |`,
];
if (globalErrors.length > 0) {
  lines.push(
    "",
    "### ❌ テストの実行前のエラー",
    "",
    ...globalErrors.slice(0, 5).map((m) => `- ${m}`),
    ...(globalErrors.length > 5 ? [`- ほか ${globalErrors.length - 5} 件（ジョブのログを確認してください）`] : []),
  );
}
if (failed.length > 0) {
  lines.push("", "### ❌ 失敗したテスト", "", ...failed.map((n) => `- ${n}`));
}
if (flaky.length > 0) {
  lines.push(
    "",
    "### ⚠️ 不安定なテスト（実行全体は成功扱い）",
    "",
    ...flaky.map((n) => `- ${n}`),
    "",
    "様子見の期間中は、不安定なテストを直してから数え直します（docs/e2e-testing.md）。",
  );
}
if (failed.length > 0 || flaky.length > 0) {
  lines.push("", "スクリーンショットとトレースは、アーティファクト `playwright-report` と `test-results` にあります。");
}
write(lines.join("\n"));
