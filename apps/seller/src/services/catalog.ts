// product-search (Step 14): two keyless demo catalogs, never a retail site. Both take the same input so they compete.
// A: DummyJSON (194 products, server-side search). B: Fake Store API (20 products, filtered here; cheaper, fewer fields).
// Upstream failure or no match throws before a 2xx, so serve() answers 4xx/5xx and nothing is charged.
import { ServiceError, type Service } from "../service.js";

export const LABEL = "demo catalog, not live marketplace listings";
const CACHE_MS = 60_000;
const CURRENCY = "not stated by source"; // neither API names a currency

type Item = { id: string; title: string; price: number; currency: string; rating: number | null; thumbnail: string | null };
type Query = { query: string; page: number; page_size: number; sort: "price_asc" | "price_desc" | "relevance"; max_price?: number };

const INPUT = {
  type: "object",
  required: ["query", "page", "page_size", "sort"],
  additionalProperties: false,
  properties: {
    query: { type: "string", minLength: 1, maxLength: 60 },
    page: { type: "integer", minimum: 1, maximum: 5 },
    page_size: { type: "integer", minimum: 1, maximum: 10 },
    sort: { enum: ["price_asc", "price_desc", "relevance"] },
    max_price: { type: "number", exclusiveMinimum: 0, maximum: 1_000_000 },
  },
};
const ITEM = {
  type: "object",
  required: ["id", "title", "price", "currency", "rating", "thumbnail"],
  properties: {
    id: { type: "string" }, title: { type: "string", minLength: 1 }, price: { type: "number", minimum: 0 }, currency: { type: "string" },
    rating: { type: ["number", "null"] }, thumbnail: { type: ["string", "null"] }, brand: { type: "string" }, category: { type: "string" },
  },
  additionalProperties: false,
};
const output = (source: string) => ({
  type: "object",
  required: ["source", "as_of", "label", "query", "page", "page_size", "total_matches", "catalog_size", "items"],
  properties: {
    source: { const: source }, as_of: { type: "string" }, label: { const: LABEL }, query: { type: "string" },
    page: { type: "integer" }, page_size: { type: "integer" }, total_matches: { type: "integer", minimum: 1 },
    catalog_size: { type: "integer", minimum: 1 }, items: { type: "array", minItems: 1, maxItems: 10, items: ITEM },
  },
  additionalProperties: false,
});

const cache = new Map<string, { at: number; data: unknown }>();
async function getJson(url: string, signal: AbortSignal): Promise<any> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  const r = await fetch(url, { signal, redirect: "error" });
  if (!r.ok) throw new Error(`${new URL(url).host} HTTP ${r.status}`);
  const data = await r.json();
  cache.set(url, { at: Date.now(), data });
  return data;
}

/** Shared tail: price cap, sort, page. Throws 404 (not charged) when nothing matches or the page is past the end. */
export function finish(all: (Item & Record<string, unknown>)[], q: Query, source: string, catalogSize: number) {
  let items = q.max_price !== undefined ? all.filter((i) => i.price <= q.max_price!) : all;
  if (q.sort !== "relevance") items = [...items].sort((a, b) => (q.sort === "price_asc" ? a.price - b.price : b.price - a.price));
  if (!items.length) throw new ServiceError(404, "no_matches", `no ${source} product matches "${q.query}"${q.max_price !== undefined ? ` at or under ${q.max_price}` : ""}`);
  const page = items.slice((q.page - 1) * q.page_size, q.page * q.page_size);
  if (!page.length) throw new ServiceError(404, "page_out_of_range", `only ${items.length} match(es); page ${q.page} is empty`);
  return { source, as_of: new Date().toISOString(), label: LABEL, query: q.query, page: q.page, page_size: q.page_size, total_matches: items.length, catalog_size: catalogSize, items: page };
}

const A_SOURCE = "dummyjson.com";
export const catalogA: Service = {
  id: "catalog-search-a",
  method: "POST",
  path: "/search",
  priceUnits: "4000",
  description: "Product search over the DummyJSON demo catalog (194 products, 24 categories; brand and category per item). Demo data, not a live marketplace.",
  timeoutMs: 10_000,
  inputSchema: INPUT,
  outputSchema: output(A_SOURCE),
  handler: async (q: Query, signal) => {
    // Server-side search and price sort; limit=0 returns every match so the price cap and paging are exact.
    const sort = q.sort === "relevance" ? "" : `&sortBy=price&order=${q.sort === "price_asc" ? "asc" : "desc"}`;
    const j = await getJson(`https://dummyjson.com/products/search?q=${encodeURIComponent(q.query)}&limit=0&select=id,title,price,rating,thumbnail,brand,category${sort}`, signal);
    if (!Array.isArray(j?.products)) throw new Error("dummyjson: no products array");
    const all = j.products.map((p: any) => ({
      id: String(p.id), title: String(p.title), price: Number(p.price), currency: CURRENCY,
      rating: typeof p.rating === "number" ? p.rating : null, thumbnail: typeof p.thumbnail === "string" ? p.thumbnail : null,
      ...(typeof p.brand === "string" ? { brand: p.brand } : {}), ...(typeof p.category === "string" ? { category: p.category } : {}),
    }));
    const size = await getJson("https://dummyjson.com/products?limit=1&select=id", signal);
    if (!Number.isInteger(size?.total)) throw new Error("dummyjson: no catalog total");
    return finish(all, q, A_SOURCE, size.total);
  },
};

const B_SOURCE = "fakestoreapi.com";
export const catalogB: Service = {
  id: "catalog-search-b",
  method: "POST",
  path: "/search",
  priceUnits: "2500",
  description: "Product search over the Fake Store API demo catalog (20 products: clothing, jewelery, electronics; no brand). Demo data, not a live marketplace.",
  timeoutMs: 10_000,
  inputSchema: INPUT,
  outputSchema: output(B_SOURCE),
  handler: async (q: Query, signal) => {
    const list = await getJson("https://fakestoreapi.com/products", signal);
    if (!Array.isArray(list)) throw new Error("fakestoreapi: not a list");
    const words = q.query.toLowerCase().split(/\s+/).filter(Boolean);
    const all = list
      .filter((p: any) => { const hay = `${p.title} ${p.category} ${p.description}`.toLowerCase(); return words.every((w) => hay.includes(w)); })
      .map((p: any) => ({
        id: String(p.id), title: String(p.title), price: Number(p.price), currency: CURRENCY,
        rating: typeof p.rating?.rate === "number" ? p.rating.rate : null, thumbnail: typeof p.image === "string" ? p.image : null,
      }));
    return finish(all, q, B_SOURCE, list.length);
  },
};
