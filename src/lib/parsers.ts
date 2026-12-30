import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import { absoluteUrl, SOURCE_BASE } from "@/lib/source";
import { chapterNumber, type Chapter, type SearchResult, type Series } from "@/lib/types";

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

function imageSource(element: cheerio.Cheerio<AnyNode>, base: string) {
  const raw = element.attr("data-src") || element.attr("data-lazy-src") ||
    element.attr("data-original") || element.attr("src");
  return raw && !raw.startsWith("data:") ? absoluteUrl(base, raw) : null;
}

function normalizeSeriesUrl(raw: string, base: string) {
  let url = absoluteUrl(base, raw);
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("toongod")) {
      parsed.protocol = "https:";
      parsed.hostname = "www.toongod.cc";
    }
    url = parsed.href;
  } catch {
    return null;
  }
  if (!/\/(webtoon|manga)\/[^/]+\/?$/i.test(url.replace(/\?.*$/, ""))) return null;
  return url.endsWith("/") ? url : `${url}/`;
}

export function parseSearchResults(html: string, pageUrl = SOURCE_BASE, limit = 30): SearchResult[] {
  const $ = cheerio.load(html);
  const results: SearchResult[] = [];
  const seen = new Set<string>();

  const push = (title: unknown, href: unknown, cover: string | null, latestChapter?: unknown) => {
    const url = normalizeSeriesUrl(String(href ?? ""), pageUrl);
    const name = clean(title).replace(/^read\s+/i, "");
    if (!url || !name || name.length < 2) return;
    const key = url.replace(/\/$/, "").toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ title: name, url, cover, latestChapter: clean(latestChapter) || null });
  };

  const containers = $(".latest-list .latest-item, .latest-item, .c-tabs-item__content, .page-item-detail, .post-item, article");
  containers.each((_, element) => {
    const item = $(element);
    const link = item.find('.mm-name a, .post-title a, .entry-title a, h3 a, h4 a, a[href*="/webtoon/"], a[href*="/manga/"]').first();
    const anchor = link.attr("href") && /\/(webtoon|manga)\//i.test(link.attr("href") || "")
      ? link
      : item.find('a[href*="/webtoon/"], a[href*="/manga/"]').first();
    if (!anchor.length) return;
    const image = item.find("img").first();
    const chapter = item.find(".latest-chap a, .chapter a, ul li a").first();
    let latest = chapter.attr("title") || chapter.text();
    if (latest.includes(" - ")) latest = latest.split(" - ").slice(1).join(" - ");
    push(
      anchor.attr("title") || item.find(".mm-name, .post-title, h3, h4").first().text() || anchor.text(),
      anchor.attr("href"),
      imageSource(image, pageUrl),
      latest,
    );
  });

  if (!results.length) {
    $('a[href*="/webtoon/"], a[href*="/manga/"]').each((_, element) => {
      const anchor = $(element);
      const parent = anchor.closest(".latest-item, .item, li, article, .row, div");
      const image = parent.find("img").first().length ? parent.find("img").first() : anchor.find("img").first();
      push(anchor.attr("title") || anchor.text(), anchor.attr("href"), imageSource(image, pageUrl));
    });
  }
  return results.slice(0, limit);
}

function titleFrom($: cheerio.CheerioAPI) {
  for (const selector of ["h1.post-title", "div.post-title h1", "h1.entry-title", ".post-title h1", ".manga-title", "h1", 'meta[property="og:title"]', "title"]) {
    const element = $(selector).first();
    if (!element.length) continue;
    const value = selector.startsWith("meta") ? element.attr("content") : element.text();
    const text = clean(value)
      .replace(/\s*[-–|]\s*(ToonGod(?:\.\w+)?|Read.*|Manhua|Manhwa|Manga).*$/i, "")
      .replace(/^Read\s+/i, "")
      .replace(/\s*\[Latest Chapters\]\s*/i, "")
      .trim();
    if (text) return text;
  }
  return "Untitled series";
}

function coverFrom($: cheerio.CheerioAPI, base: string) {
  for (const selector of ['meta[property="og:image"]', ".summary_image img", ".tab-summary img", ".manga-thumb img", ".thumb img", ".post-thumb img", "img.wp-post-image"]) {
    const element = $(selector).first();
    if (!element.length) continue;
    const raw = element.attr("content") || element.attr("data-src") || element.attr("data-lazy-src") || element.attr("src");
    const url = absoluteUrl(base, raw);
    if (url && !url.includes("data:image")) return url;
  }
  return null;
}

function cleanChapterName(raw: unknown) {
  return clean(raw)
    .replace(/\s+(\d{1,2}\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*\s+\d{2,4})$/i, "")
    .replace(/\s+\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/, "")
    .replace(/\s*new\s*$/i, "")
    .trim();
}

export function extractChapters($: cheerio.CheerioAPI, baseUrl: string): Chapter[] {
  const seen = new Set<string>();
  const chapters: Chapter[] = [];
  const push = (rawName: unknown, href: unknown, date?: unknown) => {
    const url = absoluteUrl(baseUrl, String(href ?? ""));
    if (!url || seen.has(url)) return;
    const lower = url.toLowerCase();
    if (["/genre", "/tag", "/author", "/login", "/wp-", "/page/"].some((part) => lower.includes(part))) return;
    const name = cleanChapterName(rawName);
    if (!name || name.length > 240) return;
    if (!/ch(?:apter|ap)?|episode|\/\d+/i.test(`${name} ${url}`)) return;
    seen.add(url);
    chapters.push({ name, url, number: chapterNumber(name, url), date: clean(date) || null });
  };

  for (const selector of [".wp-manga-chapter a", "li.wp-manga-chapter a", ".chapter-li a", ".listing-chapters_wrap a", ".eplister li a", "#chapterlist li a", ".chapter-list a"]) {
    $(selector).each((_, element) => {
      const anchor = $(element);
      const name = anchor.find(".chapter-name, .chapternum, span").first().text().trim() || anchor.text();
      const rowDate = anchor.closest("li").find(".chapter-release-date, .post-on, time").first().text();
      push(name, anchor.attr("href"), rowDate);
    });
    if (chapters.length) break;
  }
  return chapters;
}

function detailValue($: cheerio.CheerioAPI, labels: string[]) {
  let value = "";
  $(".post-content_item, .summary-heading, .manga-info li, .info-item, .tsinfo .imptdt").each((_, element) => {
    if (value) return;
    const item = $(element);
    const text = clean(item.text());
    if (!labels.some((label) => text.toLowerCase().startsWith(label.toLowerCase()))) return;
    const content = item.find(".summary-content, .info-value, span").last();
    value = clean(content.length ? content.text() : text.replace(new RegExp(`^(${labels.join("|")})[:\\s]*`, "i"), ""));
  });
  return value || null;
}

export function parseSeries(html: string, finalUrl: string, originalUrl: string, chapters?: Chapter[]): Omit<Series, "chapters" | "chapterCount"> {
  const $ = cheerio.load(html);
  const description = clean($(".description-summary .summary__content, .summary__content, .entry-content[itemprop='description'], .synopsis, .desc").first().text()) || null;
  const alternatives = detailValue($, ["Alternative", "Alternative Names", "Other Names"]);
  const ratingText = clean($("#averagerating, .post-total-rating .score, .rating .score, meta[itemprop='ratingValue']").first().text()) ||
    $("meta[itemprop='ratingValue']").attr("content") || "";
  const rating = Number(ratingText.match(/\d+(?:\.\d+)?/)?.[0]);
  const genres = $(".genres-content a, .manga-genres a, .genres a, a[href*='/genre/']")
    .map((_, element) => clean($(element).text())).get().filter((genre, index, all) => genre && all.indexOf(genre) === index).slice(0, 14);
  return {
    title: titleFrom($),
    cover: coverFrom($, finalUrl),
    sourceUrl: finalUrl,
    originalUrl,
    description,
    alternativeTitles: alternatives ? alternatives.split(/[,;/]/).map(clean).filter(Boolean).slice(0, 8) : [],
    author: detailValue($, ["Author", "Authors"]),
    artist: detailValue($, ["Artist", "Artists"]),
    status: detailValue($, ["Status"]),
    type: detailValue($, ["Type"]),
    genres,
    rating: Number.isFinite(rating) && rating > 0 ? rating : null,
  };
}

function looksLikePanel(url: string) {
  if (!url || url.startsWith("data:")) return false;
  const lower = url.toLowerCase();
  if (["logo", "avatar", "icon", "favicon", "spinner", "loading", "/ads", "advert", "pixel", "1x1", "blank.gif", "placeholder", "gravatar", "emoji"].some((term) => lower.includes(term))) return false;
  return /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(lower) || ["/wp-content/uploads", "/comics/", "/chapters/", "/manga/", "cdn", "chapter"].some((term) => lower.includes(term));
}

function bestSrcset(srcset?: string | null) {
  if (!srcset) return null;
  let best: string | null = null;
  let width = -1;
  for (const item of srcset.split(",")) {
    const [url, size] = item.trim().split(/\s+/);
    const candidateWidth = Number(size?.match(/(\d+)w/)?.[1] ?? 0);
    if (url && candidateWidth >= width) {
      best = url;
      width = candidateWidth;
    }
  }
  return best;
}

function fullSizeUrl(raw: string) {
  try {
    const url = new URL(raw);
    url.pathname = url.pathname.replace(/-\d{2,4}x\d{2,4}(?=\.[a-z]+$)/i, "");
    ["w", "h", "width", "height", "resize", "fit", "quality", "q"].forEach((key) => url.searchParams.delete(key));
    return url.href;
  } catch {
    return raw;
  }
}

export function extractPanels(html: string, baseUrl: string) {
  const $ = cheerio.load(html);
  const images: string[] = [];
  const seen = new Set<string>();
  const push = (raw?: string | null) => {
    const cleaned = String(raw ?? "").trim().replace(/[\r\n\t]+/g, "");
    const absolute = absoluteUrl(baseUrl, cleaned);
    if (!absolute || !looksLikePanel(absolute)) return;
    const url = fullSizeUrl(absolute);
    if (!seen.has(url)) {
      seen.add(url);
      images.push(url);
    }
  };

  let scope: cheerio.Cheerio<AnyNode> | null = null;
  for (const selector of [".reading-content", ".read-container", "#readerarea", ".reader-area", ".chapter-content", ".page-break", "#chapter-content", ".entry-content .page-break", ".entry-content", ".manga-reader", "#images", ".comic-view", ".chapter-images"]) {
    const element = $(selector);
    if (element.length && element.find("img").length) {
      scope = element;
      break;
    }
  }
  (scope ?? $.root()).find("img").each((_, element) => {
    const image = $(element);
    const candidates = [image.attr("data-large_image"), image.attr("data-full-url"), image.attr("data-original"), image.attr("data-src"), image.attr("data-lazy-src"), image.attr("data-url"), image.attr("data-cdn"), bestSrcset(image.attr("data-srcset")) || bestSrcset(image.attr("srcset")), image.attr("src")];
    const candidate = candidates.find((value) => {
      if (!value || value.startsWith("data:")) return false;
      const absolute = absoluteUrl(baseUrl, value);
      return Boolean(absolute && looksLikePanel(absolute));
    });
    if (candidate) push(candidate);
  });

  if (!images.length) {
    const scripts = $("script").map((_, element) => $(element).html() || "").get().join("\n").replace(/\\\//g, "/");
    for (const expression of [/https?:\/\/[^"'\s>]+?\.(?:jpe?g|png|webp)(?:\?[^"'\s>]*)?/gi, /["'](\/[^"']+\/chapters\/[^"']+\.(?:jpe?g|png|webp))["']/gi]) {
      let match: RegExpExecArray | null;
      while ((match = expression.exec(scripts)) !== null) push(match[1] || match[0]);
    }
  }
  return { images, title: titleFrom($) };
}
