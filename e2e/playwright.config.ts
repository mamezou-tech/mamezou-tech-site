import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

// 公開済みのサイトに対して実行するときの URL（空の文字列は「指定なし」として扱う）
const rawBaseUrl = process.env.BASE_URL?.trim();
const externalBaseUrl = rawBaseUrl ? rawBaseUrl.replace(/\/+$/, "") : undefined;

const rawPort = process.env.E2E_PORT?.trim();
const port = rawPort ? Number(rawPort) : 4173;
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`E2E_PORT の値（${rawPort}）が正しくありません。1〜65535 の整数を指定してください。`);
  process.exit(1);
}
const publicDir = fileURLToPath(new URL("../public", import.meta.url));

if (!externalBaseUrl && !existsSync(publicDir)) {
  // ビルド結果がないときは、テストを始めずに理由を示して終える
  console.error(
    "public/ がありません。先に `deno task build` を実行するか、`deno task e2e` でビルドからテストまでを実行してください。",
  );
  process.exit(1);
}

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: isCI,
  // CI だけ1回やり直す。やり直しで成功したテストは「不安定（flaky）」として報告される
  retries: isCI ? 1 : 0,
  reporter: [
    ["list"],
    ["html", { open: "never", outputFolder: "playwright-report" }],
    ["json", { outputFile: "results.json" }],
    ...(isCI ? [["github"] as const] : []),
  ],
  use: {
    baseURL: externalBaseUrl ?? `http://127.0.0.1:${port}`,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
    // Service Worker が横取りした通信は route で止められないため、使えなくする（FR-012）
    serviceWorkers: "block",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"] },
    },
  ],
  // 公開済みのサイトに対して実行するときは、サーバーを起動しない
  webServer: externalBaseUrl ? undefined : {
    // ビルド結果の public/ を、版を固定した Deno の静的ファイルサーバーで配信する。
    // --no-lock: リポジトリの deno.lock を変えない
    // --no-dir-listing: index.html がないフォルダを一覧表示せず 404 にする（ページが消えたことを見逃さない）
    command:
      `deno run --no-lock --allow-net --allow-read --allow-sys jsr:@std/http@1.1.4/file-server ../public --host 127.0.0.1 --port ${port} --no-dir-listing`,
    // 起動の確認は URL ではなくポートで行う（index.html を消したときも、サーバーは起動してテストが失敗するように）
    port,
    // ポートが使われているときは使い回さず、理由を示して止める
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
