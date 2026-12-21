/**
 * 固定ページの表示のテスト（FR-008）
 *
 * トップ・記事一覧・タグページは、現行サイトに日本語版しかないため日本語版だけを確かめる。
 * 記事詳細は日本語・英語・中国語（簡体字）と、翻訳がない記事を確かめる。
 */
import { fixedPages, langs } from "../data/fixed-pages.ts";
import { expectArticle, expectHeading, expectPostList, gotoOk, test } from "../fixtures/test.ts";

test.describe("固定ページの表示", () => {
  test("トップページが表示される", async ({ page }) => {
    await gotoOk(page, fixedPages.top);
    await expectHeading(page);
    await expectPostList(page);
  });

  for (const path of fixedPages.lists) {
    test(`記事一覧 ${path} が表示され、記事の一覧がある`, async ({ page }) => {
      await gotoOk(page, path);
      await expectHeading(page);
      await expectPostList(page);
    });
  }

  test(`タグページ ${fixedPages.tag} が表示され、記事の一覧がある`, async ({ page }) => {
    await gotoOk(page, fixedPages.tag);
    await expectHeading(page);
    await expectPostList(page);
  });

  for (const lang of langs) {
    test(`記事詳細（${lang}）が表示され、見出しと本文がある`, async ({ page }) => {
      await gotoOk(page, fixedPages.translatedArticle[lang]);
      await expectArticle(page);
    });
  }

  test("翻訳がない記事が表示され、見出しと本文がある", async ({ page }) => {
    await gotoOk(page, fixedPages.untranslatedArticle);
    await expectArticle(page);
  });
});
