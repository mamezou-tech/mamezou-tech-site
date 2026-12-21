/**
 * テストに固定で使うページ。
 *
 * - パスは baseURL に対する相対パス（`/` で始める。ページは `/` で終える）
 * - ページが削除・変更されたら、docs/e2e-testing.md の「固定ページの差し替え」に従って直す
 * - 選び方の根拠は specs/001-playwright-test-env/research.md の R5
 */
export const fixedPages = {
  /** トップページ */
  top: "/__e2e-fail-check-does-not-exist__/",
  /** 記事一覧（ブログ、全ての記事） */
  lists: ["/blogs/", "/articles/"],
  /** タグページ（記事が多く、今後も残る見込みのタグ） */
  tag: "/tags/aws/",
  /** 日本語・英語・中国語（簡体字）の翻訳がそろった記事。互いの言語切り替えで行き来できる組 */
  translatedArticle: {
    ja: "/blogs/2025/03/27/scrum-books/",
    en: "/en/blogs/2025/03/27/scrum-books/",
    zh: "/zh-CN/blogs/2025/03/27/scrum-books/",
  },
  /** 翻訳がない記事 */
  untranslatedArticle: "/blogs/2022/03/03/pss-psa/",
  /** RSS フィード（日本語版のみ） */
  feed: "/feed/feed.xml",
  /** Netlify のリライト元（`/feed/` → `/feed/feed.xml`、status 200）。BASE_URL を指定したときだけ確かめる */
  feedRewriteFrom: "/feed/",
} as const;

export type Lang = keyof typeof fixedPages.translatedArticle;
export const langs: Lang[] = ["ja", "en", "zh"];
