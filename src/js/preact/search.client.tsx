import { autocomplete } from "npm:@algolia/autocomplete-js@^1.19.0";
import {
  createElement,
  Fragment,
  render as preactRender,
} from "npm:preact@^10.25.0";
import { liteClient } from "npm:algoliasearch@^5.0.0/lite";
import contributorsJson from "../../_data/contributors.json" with {
  type: "json",
};

// 公開済みの検索専用キー(旧 base.njk に書かれていたものと同じ)
const APP_ID = "2J1G3H8B2Y";
const SEARCH_API_KEY = "7087c426ad52b9e852ae9a3eac8adc80";
const INDEX_NAME = "netlify_585ee948-cb8f-4598-a37f-e6304bfee394_main_all";

const PAGE_SIZE = 5; // 記事の表示件数(「さらに表示」で追加する単位)
const FETCH_SIZE = 100; // 除外分を見込んで多めに取得する
const DATE_SORT_TARGET = 50; // 「新しい順」は関連度の上位N件を並べ替える
const MAX_TAGS = 5;
const MAX_AUTHORS = 5;

// 一覧ページなど、検索結果から除外するパス(Algolia 側の noindex 反映までの保険)
const EXCLUDE_PATHS: RegExp[] = [
  /^\/tags\//,
  /^\/authors\//,
  /^\/articles\/(\d+\/)?$/,
  /^\/blogs\/(\d+\/)?$/,
  /^\/$/,
  /^\/__monthly-summary\/$/,
  /^\/translated\/$/,
  /^\/en\//,
];

type TagItem = { kind: "tag"; tag: string; count: number; url: string };
type AuthorItem = { kind: "author"; name: string; url: string };
type ArticleItem = {
  kind: "article";
  title: string;
  description: string;
  url: string;
  path: string;
};
type SortMode = "relevance" | "date";

const client = liteClient(APP_ID, SEARCH_API_KEY);

const jsonOnce = <T,>(url: string) => {
  let promise: Promise<T> | undefined;
  return () => (promise ??= fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json() as Promise<T>;
  }).catch((e) => {
    promise = undefined; // 次回やり直せるようにする
    throw e;
  }));
};
const loadTagIndex = jsonOnce<{ tags: { tag: string; count: number }[] }>(
  "/feed/tag-index.json",
);
const loadArticleDates = jsonOnce<Record<string, string>>(
  "/feed/article-dates.json",
);

const normalize = (s: string) => s.toLowerCase();
const toPath = (url: string) => {
  const u = new URL(url, location.origin);
  return decodeURI(u.pathname);
};
const cleanTitle = (title: string) =>
  title.replace(/\s*\|\s*豆蔵デベロッパーサイト\s*$/, "");
// クローラーが取り込んだ文字列に HTML エンティティ(&amp; など)が残っているため戻す
const decodeEntities = (s: string) =>
  s.replace(
    /&(amp|lt|gt|quot|#39);/g,
    (_, e) =>
      ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" })[e as string] ?? _,
  );

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function Highlight({ text, query }: { text: string; query: string }) {
  const terms = query.trim().split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (!terms.length) return <>{text}</>;
  const parts = text.split(new RegExp(`(${terms.join("|")})`, "gi"));
  return (
    <>
      {parts.map((part, i) => i % 2 === 1 ? <mark key={i}>{part}</mark> : part)}
    </>
  );
}

// 公式の「Search by Algolia」表記(ロゴ画像は旧 Netlify 用UIが表示していたものと同じ)
const PoweredBy = () => (
  <div class="mz-search-powered">
    <a
      href="https://www.algolia.com/"
      target="_blank"
      rel="noopener"
      aria-label="Search by Algolia"
    >
      <span>Search by</span>
      <img
        src="/img/logo/algolia-logo.svg"
        alt="Algolia"
        width="64"
        height="18"
      />
    </a>
  </div>
);

export function render({ target }: { target: HTMLElement | null }) {
  if (!target) return;

  // --- 記事検索(クエリごとに取得結果をキャッシュ) ---
  const cache = new Map<string, Promise<ArticleItem[]>>();
  let sort: SortMode = "relevance";
  let limit = PAGE_SIZE;
  let lastQuery = "";
  let hasMore = false;
  let failed = false;

  const fetchArticles = (query: string) => {
    let p = cache.get(query);
    if (!p) {
      p = client.search<
        { url: string; title: string; description?: string }
      >({
        requests: [{
          indexName: INDEX_NAME,
          query,
          hitsPerPage: FETCH_SIZE,
          facetFilters: ["lang:ja"],
          attributesToRetrieve: ["url", "title", "description"],
          attributesToHighlight: [],
          attributesToSnippet: [],
        }],
      }).then(({ results }) => {
        // deno-lint-ignore no-explicit-any
        const res = results[0] as { hits: any[] };
        const seen = new Set<string>();
        const items: ArticleItem[] = [];
        for (const hit of res.hits) {
          const path = toPath(hit.url);
          if (EXCLUDE_PATHS.some((re) => re.test(path)) || seen.has(path)) {
            continue;
          }
          seen.add(path);
          items.push({
            kind: "article",
            title: decodeEntities(cleanTitle(hit.title ?? path)),
            description: decodeEntities(hit.description ?? ""),
            url: path + (new URL(hit.url, location.origin).hash),
            path,
          });
        }
        return items;
      });
      p.catch(() => cache.delete(query));
      cache.set(query, p);
    }
    return p;
  };

  const getArticles = async (query: string): Promise<ArticleItem[]> => {
    if (query !== lastQuery) {
      lastQuery = query;
      limit = PAGE_SIZE;
    }
    failed = false;
    let items: ArticleItem[];
    try {
      items = await fetchArticles(query);
    } catch (e) {
      console.error("検索に失敗しました", e);
      failed = true;
      hasMore = false;
      return [];
    }
    if (sort === "date") {
      const dates = await loadArticleDates().catch(() => ({}));
      items = items.slice(0, DATE_SORT_TARGET).map((item, i) => ({ item, i }))
        .sort((a, b) =>
          (dates[b.item.path] ?? "").localeCompare(dates[a.item.path] ?? "") ||
          a.i - b.i
        ).map(({ item }) => item);
    }
    hasMore = items.length > limit;
    return items.slice(0, limit);
  };

  // --- 入力のたびに 3 つを同時に調べる ---
  let timer: ReturnType<typeof setTimeout> | undefined;
  const debounce = <T,>(fn: () => Promise<T>, ms = 120) =>
    new Promise<T>((resolve, reject) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn().then(resolve, reject), ms);
    });

  const placement = (target.dataset.panelPlacement as
    | "end"
    | "input-wrapper-width"
    | undefined) ?? "end";

  const instance = autocomplete<TagItem | AuthorItem | ArticleItem>({
    container: target,
    placeholder: "記事・タグ・執筆者を検索",
    openOnFocus: false,
    panelPlacement: placement,
    detachedMediaQuery: "(max-width: 768px)",
    translations: {
      clearButtonTitle: "入力を消す",
      detachedCancelButtonText: "キャンセル",
      submitButtonTitle: "検索",
    },
    renderer: { createElement, Fragment, render: preactRender },
    shouldPanelOpen: ({ state }) => state.query.trim() !== "",
    getSources: ({ query }) => {
      const q = query.trim();
      if (!q) return [];
      const needle = normalize(q);
      return [
        {
          sourceId: "tags",
          getItemUrl: ({ item }) => (item as TagItem).url,
          async getItems() {
            const { tags } = await loadTagIndex().catch(() => ({ tags: [] }));
            // 完全一致 → 前方一致 → 記事数の多い順
            const rank = (tag: string) => {
              const t = normalize(tag);
              return t === needle ? 0 : t.startsWith(needle) ? 1 : 2;
            };
            return tags
              .filter((t) => normalize(t.tag).includes(needle))
              .sort((x, y) => rank(x.tag) - rank(y.tag) || y.count - x.count)
              .slice(0, MAX_TAGS)
              .map((t): TagItem => ({
                kind: "tag",
                tag: t.tag,
                count: t.count,
                url: `/tags/${encodeURI(t.tag.toLowerCase())}/`,
              }));
          },
          templates: {
            header: () => (
              <div class="mz-search-heading mz-search-heading--tags">タグ</div>
            ),
            item: ({ item }) => {
              const it = item as TagItem;
              return (
                <a class="mz-search-tag" href={it.url}>
                  <span class="mz-search-tag__name">
                    #<Highlight text={it.tag} query={q} />
                  </span>
                  <span class="mz-search-tag__count">{it.count}件</span>
                </a>
              );
            },
          },
        },
        {
          sourceId: "authors",
          getItemUrl: ({ item }) => (item as AuthorItem).url,
          getItems() {
            return contributorsJson.contributors
              .filter((c) => normalize(c.name).includes(needle))
              .slice(0, MAX_AUTHORS)
              .map((c): AuthorItem => ({
                kind: "author",
                name: c.name,
                url: `/authors/${c.name}/`,
              }));
          },
          templates: {
            header: () => <div class="mz-search-heading">執筆者</div>,
            item: ({ item }) => {
              const it = item as AuthorItem;
              return (
                <a class="mz-search-author" href={it.url}>
                  <Highlight text={it.name} query={q} />
                </a>
              );
            },
          },
        },
        {
          sourceId: "articles",
          getItemUrl: ({ item }) => (item as ArticleItem).url,
          getItems: () => debounce(() => getArticles(q)),
          templates: {
            header: () => (
              <div class="mz-search-heading mz-search-heading--articles">
                <span>記事</span>
                <span class="mz-search-sort" role="group" aria-label="並び順">
                  {([["relevance", "関連順"], ["date", "新しい順"]] as const)
                    .map(([mode, label]) => (
                      <button
                        type="button"
                        key={mode}
                        aria-pressed={sort === mode}
                        onMouseDown={(e: Event) => e.preventDefault()}
                        onClick={() => {
                          if (sort === mode) return;
                          sort = mode;
                          limit = PAGE_SIZE;
                          instance.refresh();
                        }}
                      >
                        {label}
                      </button>
                    ))}
                </span>
              </div>
            ),
            item: ({ item }) => {
              const it = item as ArticleItem;
              return (
                <a class="mz-search-article" href={it.url}>
                  <span class="mz-search-article__title">
                    <Highlight text={it.title} query={q} />
                  </span>
                  {it.description && (
                    <span class="mz-search-article__desc">
                      <Highlight text={it.description} query={q} />
                    </span>
                  )}
                </a>
              );
            },
            footer: () =>
              hasMore
                ? (
                  <button
                    type="button"
                    class="mz-search-more"
                    onMouseDown={(e: Event) => e.preventDefault()}
                    onClick={() => {
                      limit += PAGE_SIZE;
                      instance.refresh();
                    }}
                  >
                    さらに表示
                  </button>
                )
                : null,
          },
        },
      ];
    },
    render({ children, render }, root) {
      render(
        <>
          {children}
          <PoweredBy />
        </>,
        root,
      );
    },
    renderNoResults({ state, render }, root) {
      render(
        <>
          <div class="aa-PanelLayout mz-search-empty" role="status">
            {failed
              ? "検索中にエラーが発生しました。時間をおいて再度お試しください"
              : `「${state.query}」に一致する記事・執筆者・タグが見つかりませんでした`}
          </div>
          <PoweredBy />
        </>,
        root,
      );
    },
  });
}
