/**
 * すべてのテストで使う共通フィクスチャ。
 *
 * テストでは `@playwright/test` ではなく、このファイルの `test` と `expect` を使う。
 * 次の確認が、すべてのテストに自動で当たる（specs/001-playwright-test-env/data-model.md「ページ表示の基準」）。
 *
 * - テスト対象のサイト（baseURL）以外への通信は遮断する（外部サービスの状態で結果が変わらないように）
 * - テスト対象以外のサイトへのページ移動は失敗にする（転送されて移った場合も含む）
 * - ページの文書の最終の応答が 200（または 304）でなければ失敗にする
 * - 処理されない JavaScript のエラーが起きたら失敗にする
 * - サイト内の CSS・スクリプト・画像・フォントの読み込みに失敗したら失敗にする（fetch・xhr は対象外）
 */
import { expect, type Page, test as base } from "@playwright/test";

/**
 * 外部への通信を遮断すると読み込まれなくなる外部ライブラリのうち、ページ内のスクリプトから呼ばれるもの。
 * 読み込みの前に何もしない代わり（スタブ）を定義して、「定義されていない」エラーにならないようにする。
 * 外部ライブラリが変わったら、ここを直す（docs/e2e-testing.md「外部ライブラリのスタブ」）。
 */
const externalLibraryStubs = `
  // Algolia の検索（https://cdn.jsdelivr.net/npm/@algolia/algoliasearch-netlify-frontend）
  window.algoliasearchNetlify = function () {};
  // コードのコピー（https://cdn.jsdelivr.net/npm/clipboard）
  window.ClipboardJS = class {
    constructor() {}
    on() { return this; }
    destroy() {}
  };
`;

/** 読み込みの失敗を確かめる資源の種類 */
const checkedResourceTypes = new Set(["stylesheet", "script", "image", "font"]);

type SiteGuard = {
  /** 記録した問題。テストの終わりに1件でもあれば失敗にする */
  problems: string[];
};

export const test = base.extend<{ siteGuard: SiteGuard }>({
  siteGuard: [
    async ({ page, baseURL }, use) => {
      if (!baseURL) throw new Error("baseURL が設定されていません（playwright.config.ts を確認してください）");
      const siteOrigin = new URL(baseURL).origin;
      const problems: string[] = [];
      const isSameOrigin = (url: string) => {
        try {
          return new URL(url).origin === siteOrigin;
        } catch {
          return false;
        }
      };

      await page.addInitScript(externalLibraryStubs);

      // テスト対象以外への通信を遮断する。ページ移動なら問題として記録する
      await page.route("**/*", async (route) => {
        const request = route.request();
        const url = request.url();
        if (isSameOrigin(url)) return route.continue();
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
          problems.push(`テスト対象以外のサイトへのページ移動: ${url}`);
        }
        return route.abort("blockedbyclient");
      });

      // page.route は転送の最初の URL でしか呼ばれないため、転送先は別に確かめる
      page.on("request", (request) => {
        const from = request.redirectedFrom();
        if (!from || isSameOrigin(request.url())) return;
        problems.push(`テスト対象以外のサイトへの転送: ${from.url()} → ${request.url()}`);
      });

      // ページが移った先が、テスト対象以外のサイトでないこと（転送やスクリプトによる移動を含む）
      page.on("framenavigated", (frame) => {
        if (frame !== page.mainFrame()) return;
        const url = frame.url();
        if (!/^https?:/.test(url) || isSameOrigin(url)) return;
        problems.push(`テスト対象以外のサイトへのページ移動: ${url}`);
      });

      page.on("pageerror", (error) => {
        problems.push(`処理されない JavaScript のエラー（${page.url()}）: ${error.message}`);
      });

      page.on("response", (response) => {
        const request = response.request();
        const url = response.url();
        if (!isSameOrigin(url)) return;
        const status = response.status();
        if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
          // 転送の途中（3xx）は見ず、最終の応答だけを確かめる
          if (status >= 300 && status < 400 && status !== 304) return;
          if (status !== 200 && status !== 304) problems.push(`ページの応答が ${status}: ${url}`);
          return;
        }
        if (checkedResourceTypes.has(request.resourceType()) && status >= 400) {
          problems.push(`サイト内の資源の応答が ${status}（${request.resourceType()}）: ${url}`);
        }
      });

      page.on("requestfailed", (request) => {
        const url = request.url();
        if (!isSameOrigin(url) || !checkedResourceTypes.has(request.resourceType())) return;
        const errorText = request.failure()?.errorText ?? "";
        // ページを移動したときに読み込み途中の資源が取り消されるのは問題ではない
        if (errorText.includes("ERR_ABORTED")) return;
        problems.push(`サイト内の資源の読み込みに失敗（${request.resourceType()}、${errorText}）: ${url}`);
      });

      await use({ problems });

      expect(problems, "ページ表示の基準を満たさない問題が見つかりました").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** ページを開き、転送を経た最終の応答が 200（または 304）であることを確かめる */
export async function gotoOk(page: Page, path: string) {
  const response = await page.goto(path);
  expect(response, `${path} の応答がありません`).not.toBeNull();
  expect([200, 304], `${path} の応答（${response!.status()}）`).toContain(response!.status());
  return response!;
}

/** ページの主要な見出しが表示されていることを確かめる */
export async function expectHeading(page: Page) {
  // 現行サイトでは、トップの h1 は main の外（ヘッダー）、記事の h1 は main の中にある
  const heading = page.locator("h1").first();
  await expect(heading, "主要な見出し（h1）").toBeVisible();
  await expect(heading).not.toHaveText(/^\s*$/);
}

/** 記事一覧（post-list）に記事が1件以上表示されていることを確かめる */
export async function expectPostList(page: Page) {
  await expect(page.locator(".post-list__item").first(), "記事の一覧（.post-list__item）").toBeVisible();
}

/** 記事の見出しと本文が表示されていることを確かめる */
export async function expectArticle(page: Page) {
  await expectHeading(page);
  const body = page.locator(".post__content").first();
  await expect(body, "記事の本文（.post__content）").toBeVisible();
  await expect(body).not.toHaveText(/^\s*$/);
}
