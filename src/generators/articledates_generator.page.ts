import { DateTime } from "luxon";
import { getPostArticles } from "../../lume/filters/utils.ts";

/**
 * 検索UIの「新しい順」用に、URL → 日付(YYYY-MM-DD) の対応を /feed/article-dates.json として出力する。
 * 日本語記事のみ(翻訳記事は getPostArticles が除外する)。
 * tag-index.json と同様に exclude: true で sitemap などの対象にしない。
 */
export default function* ({ search }: Lume.Data) {
  const dates: Record<string, string> = {};
  for (const post of getPostArticles(search)) {
    if (!post.url || !post.date) continue;
    dates[post.url] = DateTime.fromJSDate(post.date).toISODate()!;
  }
  yield {
    url: "/feed/article-dates.json",
    content: JSON.stringify(dates),
    exclude: true,
  };
}
