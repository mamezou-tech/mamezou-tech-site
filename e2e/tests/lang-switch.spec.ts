/**
 * 記事詳細の言語切り替えのテスト（FR-009）
 */
import { fixedPages, type Lang, langs } from "../data/fixed-pages.ts";
import { expect, expectArticle, gotoOk, test } from "../fixtures/test.ts";

test.describe("言語切り替え", () => {
  for (const from of langs) {
    for (const to of langs.filter((l) => l !== from)) {
      test(`${from} の記事から ${to} の同じ記事へ移動できる`, async ({ page }) => {
        await gotoOk(page, fixedPages.translatedArticle[from]);
        await page.locator(`.lang-switch__link-${to satisfies Lang}`).click();
        // 応答が 200 かは共通フィクスチャが確かめる
        // Netlify は /zh-CN/... を /zh-cn/... へ転送するため、大文字・小文字は区別せずに比べる
        const expected = fixedPages.translatedArticle[to].toLowerCase();
        await expect(page).toHaveURL((url) => url.pathname.toLowerCase() === expected);
        // 遅れて読み込まれる資源のエラーも共通フィクスチャが拾えるよう、読み込みの完了を待つ
        await page.waitForLoadState("load");
        await expectArticle(page);
      });
    }
  }

  test("翻訳がない記事の言語切り替えのリンクが、存在しないページを指さない", async ({ page }) => {
    await gotoOk(page, fixedPages.untranslatedArticle);
    // 現行サイトでは、翻訳がない記事に言語切り替えは表示されない。表示される場合は、リンク先がすべて開けることを確かめる
    const links = await page.locator(".lang-switch__wrapper a").evaluateAll((elements) =>
      elements.map((a) => ({ raw: a.getAttribute("href") ?? "", resolved: (a as HTMLAnchorElement).href }))
    );
    for (const link of links) {
      expect(link.raw.trim(), "言語切り替えのリンクの href").not.toBe("");
      await gotoOk(page, link.resolved);
    }
  });
});
