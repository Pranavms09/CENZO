// Mirrors the buyer's planning and ranking (apps/buyer/src/executor.ts runPipeline, apps/buyer/src/listing.ts
// listingProblem/rank/maxBatch) so the Workflow page can predict picks before paying. The buyer decides at run time.
import { USDC_ADDRESS } from './config';

export type Category = 'scraping' | 'data' | 'inference';

export interface Listing {
  id: string;
  name: string;
  category: Category;
  endpoint_url: string;
  method: string;
  price_units: string;
  asset: string;
  network: string;
  pay_to: string;
  input_schema: any;
  output_schema: any;
  reputation?: { calls?: number; success_rate?: number | null; median_latency_ms?: number | null } | null;
}

export interface Spec {
  pages: number[];
  sort: 'price_asc' | 'price_desc';
  limit: number;
  currency: { base: string; quote: string };
  summarize: { language: 'hi'; per: 'book' | 'all' };
}

const NETWORK = 'eip155:84532';
const MAX_PRICE_UNITS = 100_000n; // apps/buyer/src/listing.ts
const SCALE = 1_000_000n;

/** listing.ts listingProblem: reason the buyer would drop a listing, or null. */
export function listingProblem(l: Listing): string | null {
  if (l.network !== NETWORK) return `network ${l.network}`;
  if (typeof l.asset !== 'string' || l.asset.toLowerCase() !== USDC_ADDRESS.toLowerCase()) return `asset ${l.asset}`;
  if (!/^0x[0-9a-fA-F]{40}$/.test(l.pay_to ?? '')) return 'bad pay_to';
  if (!/^\d+$/.test(l.price_units ?? '') || BigInt(l.price_units) <= 0n || BigInt(l.price_units) > MAX_PRICE_UNITS) return `price ${l.price_units}`;
  if (!l.input_schema || typeof l.input_schema !== 'object' || !l.output_schema || typeof l.output_schema !== 'object') return 'missing schemas';
  if (l.method !== 'GET' && l.method !== 'POST') return `method ${l.method}`;
  try {
    const u = new URL(l.endpoint_url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return 'endpoint protocol';
  } catch {
    return 'bad endpoint';
  }
  return null;
}

/** listing.ts maxBatch: how many texts one summary call takes. */
export function maxBatch(l?: Listing): number {
  const p = l?.input_schema?.properties ?? {};
  const name = ['texts', 'text'].find(n => n in p);
  if (!name) return 0;
  const t = Array.isArray(p[name].type) ? p[name].type[0] : p[name].type;
  if (t === 'string') return 1;
  const m = p[name].maxItems;
  return typeof m === 'number' && m >= 1 ? Math.floor(m) : 1;
}

export interface Ranked { listing: Listing; reliability: string; costPerValid: bigint; history: string }

/** listing.ts rank: expected cost per valid output = price / reliability, reliability = (rate*calls+1)/(calls+2). */
export function rank(listings: Listing[]): Ranked[] {
  const r = listings.map(l => {
    const rate = l.reputation?.success_rate;
    const known = typeof rate === 'number' && rate >= 0 && rate <= 1;
    const calls = known ? BigInt(Math.max(0, Math.floor(l.reputation?.calls ?? 0))) : 0n;
    const succ = known ? BigInt(Math.round((rate as number) * Number(calls) * Number(SCALE))) : 0n;
    const price = BigInt(l.price_units);
    return { l, num: price * (calls + 2n) * SCALE, den: succ + SCALE, price, calls, rate: known ? (rate as number) : null, lat: l.reputation?.median_latency_ms ?? Number.MAX_SAFE_INTEGER };
  });
  r.sort((a, b) => {
    const x = a.num * b.den, y = b.num * a.den;
    if (x !== y) return x < y ? -1 : 1;
    if (a.lat !== b.lat) return a.lat - b.lat;
    return a.price < b.price ? -1 : a.price > b.price ? 1 : 0;
  });
  return r.map(({ l, num, den, calls, rate }) => ({
    listing: l,
    reliability: (Number(den) / Number((calls + 2n) * SCALE)).toFixed(3),
    costPerValid: num / den,
    history: rate === null || calls === 0n ? 'unknown, n=0' : `${Math.round(rate * 100)}% of ${calls} calls`,
  }));
}

export interface PlanStep { key: string; label: string; category: Category; ranked: Ranked[]; pick?: Listing; units: bigint }
export interface Plan { steps: PlanStep[]; estimate: bigint; batch: number; dropped: { name: string; why: string }[] }

/** executor.ts order: one scrape per page, then one FX rate, then ceil(texts / batch) summary calls. */
export function buildPlan(spec: Spec, services: Listing[]): Plan {
  const dropped: Plan['dropped'] = [];
  const lists = {} as Record<Category, Ranked[]>;
  for (const c of ['scraping', 'data', 'inference'] as Category[]) {
    const ok = services.filter(l => l.category === c).filter(l => {
      const why = listingProblem(l);
      if (why) dropped.push({ name: l.name, why });
      return !why;
    });
    lists[c] = rank(ok);
  }
  const top = (c: Category) => lists[c][0]?.listing;
  const price = (c: Category) => (top(c) ? BigInt(top(c)!.price_units) : 0n);
  const batch = Math.max(1, maxBatch(top('inference')) || 1);
  const nTexts = spec.summarize.per === 'book' ? spec.limit : 1;
  const nInf = Math.ceil(nTexts / batch);

  const steps: PlanStep[] = [
    ...spec.pages.map(p => ({ key: `scrape-${p}`, label: `Scrape catalogue page ${p}`, category: 'scraping' as Category, ranked: lists.scraping, pick: top('scraping'), units: price('scraping') })),
    { key: 'rate', label: `FX rate ${spec.currency.base}→${spec.currency.quote}`, category: 'data', ranked: lists.data, pick: top('data'), units: price('data') },
    ...Array.from({ length: nInf }, (_, i) => ({ key: `summary-${i + 1}`, label: nInf > 1 ? `Hindi summary, batch ${i + 1}` : 'Hindi summary', category: 'inference' as Category, ranked: lists.inference, pick: top('inference'), units: price('inference') })),
  ];
  return { steps, estimate: steps.reduce((a, s) => a + s.units, 0n), batch, dropped };
}

/** How many leading steps the budget covers if every call settles at its listed price (reservation order above). */
export function coveredSteps(plan: Plan, budget: bigint): number {
  let left = budget;
  for (let i = 0; i < plan.steps.length; i++) {
    if (plan.steps[i].units > left) return i;
    left -= plan.steps[i].units;
  }
  return plan.steps.length;
}
