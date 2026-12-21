/**
 * RSS フィードのテスト（FR-010、FR-017）
 */
import type { Page } from "@playwright/test";
import { fixedPages } from "../data/fixed-pages.ts";
import { expect, test } from "../fixtures/test.ts";

/** XML として読み取れるか（解析エラーがないか）と、記事（entry / item）の数を調べる */
async function inspectFeed(page: Page, xml: string) {
  return await page.evaluate((text) => {
    const doc = new DOMParser().parseFromString(text, "application/xml");
    return {
      parseError: doc.querySelector("parsererror")?.textContent ?? null,
      entries: doc.querySelectorAll("entry, item").length,
    };
  }, xml);
}

test.describe("RSS フィード", () => {
  test(`${fixedPages.feed} が XML として読め、記事が1件以上ある`, async ({ page, request }) => {
    // 転送をたどると、テスト対象以外（本番など）のフィードを取ってきて成功してしまうため、転送はたどらない
    const response = await request.get(fixedPages.feed, { maxRedirects: 0 });
    expect(response.status(), `${fixedPages.feed} の応答`).toBe(200);
    const result = await inspectFeed(page, await response.text());
    expect(result.parseError, "XML の解析エラー").toBeNull();
    expect(result.entries, "記事の数").toBeGreaterThan(0);
  });

  test(`${fixedPages.feedRewriteFrom} が ${fixedPages.feed} と同じ XML を返す（Netlify のリライト）`, async ({ page, request }) => {
    // Netlify の機能なので、公開済みのサイト（BASE_URL）に対して実行するときだけ確かめる
    test.skip(!process.env.BASE_URL?.trim(), "BASE_URL を指定したときだけ確かめる（手元のビルド結果では再現できない）");
    // リライト（転送ではない）なので、転送をたどらずに 200 が返ること
    const rewritten = await request.get(fixedPages.feedRewriteFrom, { maxRedirects: 0 });
    expect(rewritten.status(), `${fixedPages.feedRewriteFrom} の応答`).toBe(200);
    const result = await inspectFeed(page, await rewritten.text());
    expect(result.parseError, "XML の解析エラー").toBeNull();
    expect(result.entries, "記事の数").toBeGreaterThan(0);
    const original = await request.get(fixedPages.feed, { maxRedirects: 0 });
    expect(original.status(), `${fixedPages.feed} の応答`).toBe(200);
    expect(await rewritten.text()).toBe(await original.text());
  });
});
