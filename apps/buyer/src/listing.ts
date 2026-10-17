// Registry listing shape (contract with apps/registry) and helpers for choosing and calling sellers.
import { NETWORK, USDC } from "@agent/shared";
import { compileLoose, errorsText, type JsonSchema } from "@agent/shared/schema";

export const MAX_PRICE_UNITS = 100_000n;

export type Category = "data" | "inference" | "scraping" | "product-search";

export type Listing = {
  id: string; // service_id
  name: string;
  category: Category;
  endpoint_url: string; // full URL including path
  method: "GET" | "POST";
  price_units: string;
  network: string;
  asset: string;
  pay_to: string;
  input_schema: JsonSchema;
  output_schema: JsonSchema;
  description?: string;
  created_at?: string;
  reputation?: { calls?: number; success_rate?: number | null; median_latency_ms?: number | null };
};

/** Strike key: one seller may list several services; strike the wallet that gets paid. */
export const sellerKey = (l: Listing) => l.pay_to.toLowerCase();

/** Reason a listing is unusable, or null if it is fine. */
export function listingProblem(l: Listing): string | null {
  if (l.network !== NETWORK) return `network ${l.network}`;
  if (typeof l.asset !== "string" || l.asset.toLowerCase() !== USDC.toLowerCase()) return `asset ${l.asset}`;
  if (!/^0x[0-9a-fA-F]{40}$/.test(l.pay_to ?? "")) return "bad pay_to";
  if (!/^\d+$/.test(l.price_units ?? "") || BigInt(l.price_units) <= 0n || BigInt(l.price_units) > MAX_PRICE_UNITS) return `price ${l.price_units}`;
  if (!l.input_schema || typeof l.input_schema !== "object" || !l.output_schema || typeof l.output_schema !== "object") return "missing schemas";
  if (l.method !== "GET" && l.method !== "POST") return `method ${l.method}`;
  try {
    const u = new URL(l.endpoint_url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "endpoint protocol";
  } catch {
    return "bad endpoint";
  }
  try {
    compileLoose(l.input_schema);
    compileLoose(l.output_schema);
  } catch {
    return "uncompilable schema";
  }
  return null;
}

// Canonical input property -> accepted alternative names in a seller's input schema.
const ALIASES: Record<string, string[]> = {
  page: ["page", "pageNumber", "page_number"],
  base: ["base", "from"],
  quote: ["quote", "to"],
  texts: ["texts", "text"],
};

type Props = Record<string, { type?: string | string[]; maxItems?: number }>;
const props = (s: JsonSchema) => ((s.properties ?? {}) as Props);
const typeOf = (p?: { type?: string | string[] }) => (Array.isArray(p?.type) ? p!.type[0] : p?.type);

/** Map a canonical input onto the listing's input schema, or explain why it cannot take it. */
export function adaptInput(l: Listing, canonical: Record<string, unknown>): { input: Record<string, unknown> } | { problem: string } {
  const p = props(l.input_schema);
  const input: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(canonical)) {
    const name = (ALIASES[key] ?? [key]).find((n) => n in p);
    if (!name) return { problem: `input schema has no property for ${key}` };
    let v: unknown = value;
    if (Array.isArray(v) && typeOf(p[name]) === "string") {
      if (v.length !== 1) return { problem: `${name} takes one string` };
      v = v[0];
    }
    // GET inputs travel as query strings, so the seller sees strings.
    if (l.method === "GET") v = Array.isArray(v) ? v.map(String) : String(v);
    else if (typeOf(p[name]) === "integer" || typeOf(p[name]) === "number") v = Number(v);
    input[name] = v;
  }
  const valid = compileLoose(l.input_schema);
  if (!valid(input)) return { problem: `input rejected by schema: ${errorsText(valid)}` };
  return { input };
}

/** Max texts per inference call, read from the listing's input schema (1 if it takes a single string). */
export function maxBatch(l: Listing): number {
  const p = props(l.input_schema);
  const name = ALIASES.texts.find((n) => n in p);
  if (!name) return 0;
  if (typeOf(p[name]) === "string") return 1;
  const m = p[name].maxItems;
  return typeof m === "number" && m >= 1 ? Math.floor(m) : 1;
}

export type Ranked = { listing: Listing; why: string };

const SCALE = 1_000_000n;

/**
 * Rank by expected cost per valid output = price / reliability, reliability = (success_rate*calls + 1)/(calls + 2)
 * (0.5 with no history). success_rate is scaled to an integer so comparison is exact bigint cross-multiplication.
 * Tie-break: median latency, then price.
 */
export function rank(listings: Listing[]): Ranked[] {
  const r = listings.map((l) => {
    const rate = l.reputation?.success_rate;
    const known = typeof rate === "number" && rate >= 0 && rate <= 1;
    const calls = known ? BigInt(Math.max(0, Math.floor(l.reputation?.calls ?? 0))) : 0n;
    const succ = known ? BigInt(Math.round(rate * Number(calls) * Number(SCALE))) : 0n; // successes x SCALE
    const price = BigInt(l.price_units);
    // cost = price / reliability = price * (calls+2) * SCALE / (succ + SCALE)
    return { l, num: price * (calls + 2n) * SCALE, den: succ + SCALE, price, calls, rate: known ? rate : null, lat: l.reputation?.median_latency_ms ?? Number.MAX_SAFE_INTEGER };
  });
  r.sort((a, b) => {
    const x = a.num * b.den, y = b.num * a.den;
    if (x !== y) return x < y ? -1 : 1;
    if (a.lat !== b.lat) return a.lat - b.lat;
    return a.price < b.price ? -1 : a.price > b.price ? 1 : 0;
  });
  return r.map(({ l, num, den, price, calls, rate, lat }) => ({
    listing: l,
    why: `price ${price} units, reliability ${(Number(den) / Number((calls + 2n) * SCALE)).toFixed(3)} ` +
      `(${rate === null || calls === 0n ? "no history" : `${Math.round(rate * 100)}% of ${calls} calls`}), expected cost ${num / den} units per valid output` +
      (lat !== Number.MAX_SAFE_INTEGER ? `, median latency ${lat}ms` : ""),
  }));
}

/** Listings for one seller from its free GET /schema (same mapping the registry seeder uses). */
export async function listingsFromSchema(base: string, category: Category): Promise<Listing[]> {
  const r = await fetch(`${base.replace(/\/$/, "")}/schema`, { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(`${base}/schema HTTP ${r.status}`);
  const s = (await r.json()) as {
    network: string; asset: string; payTo: string;
    services: { id: string; method: "GET" | "POST"; path: string; priceUnits: string; description: string; inputSchema: JsonSchema; outputSchema: JsonSchema }[];
  };
  return s.services.map((svc) => ({
    id: svc.id, name: svc.id, category, endpoint_url: `${base.replace(/\/$/, "")}${svc.path}`, method: svc.method,
    price_units: svc.priceUnits, network: s.network, asset: s.asset, pay_to: s.payTo,
    input_schema: svc.inputSchema, output_schema: svc.outputSchema, description: svc.description,
    created_at: new Date().toISOString(), reputation: { calls: 0, success_rate: null, median_latency_ms: null },
  }));
}
