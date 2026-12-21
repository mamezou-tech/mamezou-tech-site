/**
 * サイトのナビゲーションのテスト（FR-010）
 *
 * ナビゲーションのリンク先は、どの言語の記事ページでも同じ（表示名だけが変わる）。
 * 3言語の記事ページでメニューとサイト内リンクがあることを確かめ、リンク先は重複を除いて確かめる。
 */
import type { Page } from "@playwright/test";
import { fixedPages, langs } from "../data/fixed-pages.ts";
import { expect, expectHeading, gotoOk, test } from "../fixtures/test.ts";

/**
 * ナビゲーションのメニューを表示する。
 * 現行サイトは、パソコンの幅でもスマートフォンの幅でも、メニューボタン（三本線）を押して開く作りになっている。
 */
async function openMenu(page: Page) {
  const menu = page.locator(".tdbc-sitenav .menu");
  if (!(await menu.isVisible())) {
    await page.locator(".tdbc-sitenav .menu-button").click();
  }
  await expect(menu, "ナビゲーションのメニュー").toBeVisible();
  return menu;
}

/** 本番のサイトのホスト。テスト対象がほかのとき、ここを指すリンクは「自サイトの絶対 URL の誤り」とみなす */
const PRODUCTION_HOST = "developer.mamezou-tech.com";

/**
 * メニューにあるサイト内リンクのパスを集める。
 * サイトの外へのリンク（意図した外部リンク）は除く。ただし、テスト対象ではない本番のサイトを指すリンクは、
 * サイト内リンクを誤って本番の絶対 URL にしたものとして失敗にする（プレビューや手元で本番へ移ってしまうため）。
 */
async function collectSiteLinks(page: Page) {
  const menu = await openMenu(page);
  const origin = new URL(page.url()).origin;
  const urls = (await menu.locator("a[href]").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href)))
    .map((href) => new URL(href));
  const toProduction = urls.filter((url) => url.origin !== origin && url.hostname === PRODUCTION_HOST);
  expect(toProduction.map((url) => url.href), "テスト対象ではない本番のサイトを指すリンク").toEqual([]);
  return urls.filter((url) => url.origin === origin).map((url) => url.pathname);
}

test.describe("ナビゲーション", () => {
  for (const lang of langs) {
    test(`${lang} の記事ページで、メニューにサイト内リンクがある`, async ({ page }) => {
      await gotoOk(page, fixedPages.translatedArticle[lang]);
      const links = await collectSiteLinks(page);
      expect(links.length, "サイト内リンクの数").toBeGreaterThan(0);
    });
  }

  test("ナビゲーションのサイト内リンクの先が、それぞれ表示される", async ({ page }) => {
    // 1つのテストで多くのページを順に開くため、時間の上限を3倍にする（CI や BASE_URL 指定時の余裕）
    test.slow();
    const all = new Set<string>();
    for (const lang of langs) {
      await gotoOk(page, fixedPages.translatedArticle[lang]);
      for (const link of await collectSiteLinks(page)) all.add(link);
    }
    expect(all.size).toBeGreaterThan(0);
    for (const path of all) {
      await test.step(path, async () => {
        await gotoOk(page, path);
        await expectHeading(page);
        await expect(page.locator("main").first(), `${path} の本文（main）`).not.toHaveText(/^\s*$/);
      });
    }
  });
});
