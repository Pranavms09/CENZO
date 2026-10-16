// scraping: one books.toscrape.com catalogue page per call, only if robots.txt allows it.
import { ServiceError, type Service } from "../service.js";

const ORIGIN = "https://books.toscrape.com";
const UA = "agent-economy-scraper/0.1 (hackathon; one page per paid call)";
const RATINGS: Record<string, number> = { One: 1, Two: 2, Three: 3, Four: 4, Five: 5 };

// robots.txt cache. 404 = no rules = allowed; any other failure = refuse (fail closed).
let robots: { at: number; disallow: string[] } | undefined;
async function allowed(path: string, signal: AbortSignal): Promise<boolean> {
  if (!robots || Date.now() - robots.at > 3_600_000) {
    const r = await fetch(`${ORIGIN}/robots.txt`, { signal, headers: { "user-agent": UA } });
    if (r.status === 404) robots = { at: Date.now(), disallow: [] };
    else if (r.ok) robots = { at: Date.now(), disallow: parseDisallow(await r.text()) };
    else throw new ServiceError(503, "robots_unavailable", `robots.txt HTTP ${r.status}; refusing to scrape`);
  }
  return !robots.disallow.some((d) => d && path.startsWith(d));
}

// shortcut: only honours "User-agent: *" groups and Disallow prefixes (no Allow/wildcards); fine for this site.
export function parseDisallow(txt: string): string[] {
  const out: string[] = [];
  let star = false;
  for (const raw of txt.split("\n")) {
    const line = raw.split("#")[0].trim();
    const [k, ...rest] = line.split(":");
    const v = rest.join(":").trim();
    if (/^user-agent$/i.test(k)) star = v === "*";
    else if (star && /^disallow$/i.test(k)) out.push(v);
  }
  return out;
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

export function parsePage(html: string, pageUrl: string) {
  const books = [...html.matchAll(/<article class="product_pod">([\s\S]*?)<\/article>/g)].map(([, a]) => {
    const link = a.match(/<h3><a href="([^"]+)" title="([^"]+)"/);
    const price = a.match(/<p class="price_color">£(\d+\.\d{2})<\/p>/);
    const rating = a.match(/<p class="star-rating (\w+)">/);
    const avail = a.match(/<p class="instock availability">[\s\S]*?([A-Za-z][A-Za-z ]+?)\s*<\/p>/);
    return {
      title: link ? decode(link[2]) : "",
      url: link ? new URL(link[1], pageUrl).href : "",
      price: { currency: "GBP", amount: price?.[1] ?? "" },
      rating: rating ? RATINGS[rating[1]] : 0,
      availability: avail?.[1].trim() ?? "",
    };
  });
  const next = html.match(/<li class="next"><a href="page-(\d+)\.html">/);
  return { books, nextPage: next ? Number(next[1]) : null };
}

const BOOK = {
  type: "object",
  required: ["title", "url", "price", "rating", "availability"],
  properties: {
    title: { type: "string", minLength: 1 },
    url: { type: "string", format: "uri", pattern: "^https://books\\.toscrape\\.com/catalogue/" },
    price: {
      type: "object",
      required: ["currency", "amount"],
      properties: { currency: { const: "GBP" }, amount: { type: "string", pattern: "^\\d+\\.\\d{2}$" } },
      additionalProperties: false,
    },
    rating: { type: "integer", minimum: 1, maximum: 5 },
    availability: { type: "string", minLength: 1 },
  },
  additionalProperties: false,
};

export const books: Service = {
  id: "books-page",
  method: "GET",
  path: "/books",
  priceUnits: "5000",
  description: "Scrape one books.toscrape.com catalogue page (20 books: title, price, rating, availability)",
  timeoutMs: 10000,
  inputSchema: {
    type: "object",
    required: ["page"],
    properties: { page: { type: "string", pattern: "^[1-9][0-9]{0,2}$" } },
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    required: ["page", "url", "count", "books", "nextPage"],
    properties: {
      page: { type: "integer", minimum: 1 },
      url: { type: "string", format: "uri" },
      count: { type: "integer", minimum: 1, maximum: 20 },
      books: { type: "array", minItems: 1, maxItems: 20, items: BOOK },
      nextPage: { type: ["integer", "null"] },
    },
    additionalProperties: false,
  },
  handler: async ({ page }: { page: string }, signal) => {
    const path = `/catalogue/page-${Number(page)}.html`;
    if (!(await allowed(path, signal))) throw new ServiceError(403, "robots_disallowed", `${path} disallowed by robots.txt`);
    const url = ORIGIN + path;
    const r = await fetch(url, { signal, headers: { "user-agent": UA } });
    if (r.status === 404) throw new ServiceError(404, "page_not_found", `catalogue page ${page} does not exist`);
    if (!r.ok) throw new Error(`books.toscrape.com HTTP ${r.status}`);
    const { books, nextPage } = parsePage(await r.text(), url);
    // Output schema check in serve() rejects partial parses (empty fields), so a layout change is never charged.
    return { page: Number(page), url, count: books.length, books, nextPage };
  },
};
