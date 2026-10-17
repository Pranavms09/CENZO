// Step 13: the one place that says which outside sources the registered sellers really fetch, per capability.
// Used by the free-text guard (before the parser and before any seller call) and served at GET /sources.
// Keep in step with apps/seller/src/services/*: each entry names the upstream that seller code calls.
import type { Category } from "./listing.js";

export type Source = { domain: string; seller: string; what: string };

export const SUPPORTED_SOURCES: Record<Category, Source[]> = {
  scraping: [{ domain: "books.toscrape.com", seller: "books-page", what: "book catalogue pages (title, price, rating, stock)" }],
  data: [
    { domain: "frankfurter.dev", seller: "fx-rate", what: "ECB reference exchange rate for one currency pair" },
    { domain: "query1.finance.yahoo.com", seller: "stock-screen", what: "1-year daily closes of 25 US tickers (bundled snapshot fallback)" },
    { domain: "local", seller: "unit-convert-basic, unit-convert-pro", what: "unit conversion computed by the seller (no upstream)" },
  ],
  inference: [
    { domain: "generativelanguage.googleapis.com", seller: "summarize-hi", what: "Hindi summary of 1-2 texts (Google Gemini)" },
    { domain: "local", seller: "text-stats", what: "word counts and top terms computed by the seller (no upstream)" },
  ],
  "product-search": [
    { domain: "dummyjson.com", seller: "catalog-search-a", what: "DummyJSON demo product catalog (not a live marketplace)" },
    { domain: "fakestoreapi.com", seller: "catalog-search-b", what: "Fake Store API demo catalog, 20 items (not a live marketplace)" },
  ],
};

export const EXAMPLES = [
  "Find the cheapest book on page 1, show its price in INR, and give me a Hindi summary.",
  "find phone under 500, page 1",
];

const DOMAINS = Object.values(SUPPORTED_SOURCES).flat().map((s) => s.domain).filter((d) => d !== "local");

// Bare domains and URLs: labels of letters/digits/hyphens joined by dots, ending in an alphabetic TLD of 2+ letters.
// shortcut: a file name like "report.pdf" also matches and is refused; add an extension allow-list if that bites.
const DOMAIN_RE = /\b(?:https?:\/\/)?((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24})\b/gi;

/** Domains named in the text, lower-cased, without "www.". */
export function requestedDomains(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(DOMAIN_RE)) out.add(m[1].toLowerCase().replace(/^www\./, ""));
  return [...out];
}

/** A requested domain is covered when it is a supported domain, a subdomain of one, or its parent (toscrape.com). */
const covered = (d: string) => DOMAINS.some((s) => s === d || s.endsWith(`.${d}`) || d.endsWith(`.${s}`));

/** null if every named domain is covered; else the 422 body. */
export function unsupportedSource(text: string): null | { error: "unsupported_source"; message: string; requested: string[]; supported: string[]; examples: string[] } {
  const bad = requestedDomains(text).filter((d) => !covered(d));
  if (!bad.length) return null;
  return {
    error: "unsupported_source",
    message: `No registered agent covers ${bad.join(", ")}. Available sources: ${DOMAINS.join(", ")}.`,
    requested: bad,
    supported: DOMAINS,
    examples: EXAMPLES,
  };
}
