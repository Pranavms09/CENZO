// Fixed pipeline: scrape pages -> filter/rank locally -> FX rate -> Hindi summaries (batched) -> combine.
// All spending goes through attempt() (pay.ts); this file only decides what to buy and from whom.
import { Budget, Semaphore } from "./budget.js";
import { adaptInput, listingProblem, maxBatch, rank, sellerKey, type Category, type Listing } from "./listing.js";
import { attempt, type Outcome, type PayDeps } from "./pay.js";
import type { Registry } from "./registry.js";
import type { TaskSpec } from "./spec.js";
import { explain } from "./explain.js";

export type Step = {
  service_name: string;
  status: string; // ledger status, "settlement_unknown", "estimate" or "skipped"
  units: string;
  tx_hash: string | null;
  reason?: string | null;
  why?: string;
  seller?: string;
};

export type RunStatus = "running" | "done" | "stopped_budget" | "failed";

export type Run = {
  run_id: string;
  status: RunStatus;
  budget: Budget;
  steps: Step[];
  explanation: string | null;
  stop_reason: string | null;
  result: unknown;
  settled: Promise<void>; // resolves when the run and all its pending settlements finish
};

export type Ctx = {
  budget: Budget;
  sem: Semaphore;
  strikes: Set<string>;
  run: { id: string; onLateCharge?: (o: { ledgerId: string; units: bigint; tx: string | null }) => void };
  deps: PayDeps;
  steps: Step[];
  pending: Promise<unknown>[];
};

export type Bought = { ok: true; listing: Listing; data: unknown; why: string } | { ok: false; budgetBlocked: boolean; reasons: string[] };

const stepOf = (l: Listing, o: Outcome, why: string): Step => ({
  service_name: l.name, seller: sellerKey(l), status: o.status, units: o.paid.toString(), tx_hash: o.tx, reason: o.reason, why,
});

/** Problem with schema-valid output that the pipeline still cannot use, or null if usable. */
export type Usable = (data: unknown) => string | null;

/** Try ranked candidates in order until one returns usable output. Junk, unreadable output, bad 402s and failures fail over. */
export async function buyWithFailover(candidates: Listing[], canonical: Record<string, unknown>, ctx: Ctx, usable: Usable = () => null): Promise<Bought> {
  const reasons: string[] = [];
  let budgetBlocked = false;
  for (const { listing: l, why } of rank(candidates)) {
    if (ctx.strikes.has(sellerKey(l))) continue;
    const adapted = adaptInput(l, canonical);
    if ("problem" in adapted) {
      reasons.push(`${l.name}: ${adapted.problem}`);
      continue;
    }
    // A not-charged failure (seller error, facilitator glitch) gets one retry with a fresh signature.
    for (let tries = 0; tries < 2; tries++) {
      const a = await ctx.sem.run(() => attempt(l, adapted.input, ctx.budget, ctx.run, ctx.deps));
      if (a.kind === "unknown") {
        // Reservation stays held until the chain resolves it; the step shows settlement_unknown meanwhile.
        const step: Step = { service_name: l.name, seller: sellerKey(l), status: "settlement_unknown", units: a.asked.toString(), tx_hash: null, why };
        ctx.steps.push(step);
        ctx.pending.push(a.settled.then((o) => {
          Object.assign(step, stepOf(l, o, why));
          if (o.lateCheck) void o.lateCheck.then(() => Object.assign(step, stepOf(l, o, why)));
        }));
        reasons.push(`${l.name}: settlement unknown`);
        continue;
      }
      const step = stepOf(l, a, why);
      ctx.steps.push(step);
      // Late re-check may turn this not-charged row into paid; refresh the step when it does.
      if (a.lateCheck) void a.lateCheck.then(() => Object.assign(step, stepOf(l, a, why)));
      if (a.status === "paid" && a.data !== undefined) {
        const problem = usable(a.data);
        if (!problem) return { ok: true, listing: l, data: a.data, why };
        // Passed the listed schema but lacks what the pipeline needs: paid, rejected, not used.
        a.status = "paid_output_rejected";
        a.reason = `output unusable: ${problem}`;
        a.data = undefined;
        a.strike = true;
        await ctx.deps.store.updateLedger(a.ledgerId, { status: a.status, reason: a.reason });
        Object.assign(step, stepOf(l, a, why));
      }
      reasons.push(`${l.name}: ${a.status}${a.reason ? ` (${a.reason})` : ""}`);
      if (a.strike) { ctx.strikes.add(sellerKey(l)); break; }
      if (a.status === "refused" && a.reason?.startsWith("budget:")) { budgetBlocked = true; break; }
      if (a.status !== "failed_not_charged") break;
    }
  }
  if (!reasons.length) reasons.push("no usable listing");
  return { ok: false, budgetBlocked, reasons };
}

type Book = { title: string; pence: bigint; price: string; rating: number; availability?: string; url?: string };

function booksFrom(data: unknown): Book[] {
  const arr = Array.isArray(data) ? data : Array.isArray((data as { books?: unknown })?.books) ? (data as { books: unknown[] }).books : [];
  const out: Book[] = [];
  for (const b of arr as Record<string, unknown>[]) {
    const raw = typeof b?.price === "object" && b.price ? (b.price as { amount?: unknown }).amount : b?.price;
    const m = String(raw ?? "").match(/^(\d+)(?:\.(\d{1,2}))?$/);
    if (!m || typeof b.title !== "string") continue;
    out.push({
      title: b.title, pence: BigInt(m[1]) * 100n + BigInt((m[2] ?? "0").padEnd(2, "0")), price: `${m[1]}.${(m[2] ?? "0").padEnd(2, "0")}`,
      rating: Number(b.rating), availability: typeof b.availability === "string" ? b.availability : undefined, url: typeof b.url === "string" ? b.url : undefined,
    });
  }
  return out;
}

/** Converted display price; book prices are display data, not payments, but stay exact via 1e6-scaled integers. */
function convert(pence: bigint, rate: number): string {
  const micro = BigInt(Math.round(rate * 1e6));
  const v = (pence * micro) / 1_000_000n; // hundredths of quote currency
  return `${v / 100n}.${(v % 100n).toString().padStart(2, "0")}`;
}

// What each stage needs from a seller's output, beyond its own schema.
export const needBooks: Usable = (d) => (booksFrom(d).length ? null : "no books with a title and a price");
export const needRate: Usable = (d) => {
  const rate = (d as { rate?: unknown })?.rate;
  return typeof rate === "number" && Number.isFinite(rate) && rate > 0 ? null : "no positive numeric rate";
};
export const needSummaries = (n: number): Usable => (d) => {
  const s = (d as { summaries?: unknown })?.summaries;
  if (!Array.isArray(s)) return "no summaries array";
  const idx = new Set(s.filter((x) => typeof x?.summary === "string" && x.summary.trim() && Number.isInteger(x.index)).map((x) => x.index));
  for (let i = 0; i < n; i++) if (!idx.has(i)) return `missing summary for text ${i}`;
  return null;
};

export async function runPipeline(run: Run, spec: TaskSpec, maxConcurrency: number, registry: Registry, deps: PayDeps): Promise<void> {
  const ctx: Ctx = {
    budget: run.budget, sem: new Semaphore(maxConcurrency), strikes: new Set(), steps: run.steps, pending: [],
    run: {
      id: run.run_id,
      onLateCharge: (o) => {
        run.explanation = `${run.explanation ?? ""}\nCorrection: a payment recorded as not charged was charged after all (${o.units} units, tx ${o.tx ?? "unknown"}).`;
      },
    },
    deps,
  };
  const missing: { what: string; units: bigint; budget: boolean }[] = [];

  // Only listings that can take this pipeline's inputs compete: other services in the same category
  // (unit conversion, text stats) must not change the books estimate, ranking or batch size.
  type BookCat = Exclude<Category, "product-search">;
  const fits: Record<BookCat, Record<string, unknown>> = { scraping: { page: 1 }, data: { base: "GBP", quote: "INR" }, inference: { texts: ["Book: A sample title. Price GBP 10.00. Rating 3 of 5."] } };
  const lists = {} as Record<BookCat, Listing[]>;
  for (const c of ["scraping", "data", "inference"] as BookCat[]) {
    lists[c] = (await registry.list(c)).filter((l) => !listingProblem(l) && !("problem" in adaptInput(l, fits[c])));
  }
  const top = (c: BookCat) => rank(lists[c])[0]?.listing;
  const price = (l?: Listing) => (l ? BigInt(l.price_units) : 0n);

  // Cost estimate from listing prices (first step).
  const nTexts = spec.summarize.per === "book" ? spec.limit : 1;
  const batch = Math.max(1, maxBatch(top("inference") ?? ({ input_schema: {} } as Listing)) || 1);
  const nInf = Math.ceil(nTexts / batch);
  const estimate = BigInt(spec.pages.length) * price(top("scraping")) + price(top("data")) + BigInt(nInf) * price(top("inference"));
  run.steps.push({
    service_name: "estimate", status: "estimate", units: estimate.toString(), tx_hash: null,
    reason: `${spec.pages.length} scrape x ${price(top("scraping"))} + 1 rate x ${price(top("data"))} + ${nInf} summary call(s) x ${price(top("inference"))} (batch ${batch}); budget ${run.budget.budget}`,
  });
  const facts: { scrape: string[]; rate?: string; summarize?: string } = { scrape: [] };

  // 1. Scrape pages in parallel (bounded by the semaphore inside buyWithFailover).
  const pages = await Promise.all(spec.pages.map((p) => buyWithFailover(lists.scraping, { page: p }, ctx, needBooks)));
  let books: Book[] = [];
  pages.forEach((r, i) => {
    if (r.ok) { books.push(...booksFrom(r.data)); facts.scrape.push(`page ${spec.pages[i]} from ${r.listing.name}`); }
    else missing.push({ what: `catalogue page ${spec.pages[i]}`, units: price(top("scraping")), budget: r.budgetBlocked });
  });

  // 2. Filter and rank locally.
  if (spec.rating) books = books.filter((b) => b.rating === spec.rating);
  books.sort((a, b) => (a.pence === b.pence ? a.title.localeCompare(b.title) : (a.pence < b.pence) === (spec.sort === "price_asc") ? -1 : 1));
  books = books.slice(0, spec.limit);

  // 3. FX rate, only if there is something to convert.
  let rate: number | undefined;
  if (books.length) {
    const r = await buyWithFailover(lists.data, { base: spec.currency.base, quote: spec.currency.quote }, ctx, needRate);
    if (r.ok) { rate = (r.data as { rate: number }).rate; facts.rate = r.listing.name; }
    else missing.push({ what: `${spec.currency.base}/${spec.currency.quote} rate`, units: price(top("data")), budget: !r.ok && r.budgetBlocked });
  } else if (!missing.length) {
    missing.push({ what: "books matching the filter", units: 0n, budget: false });
  } else missing.push({ what: `${spec.currency.base}/${spec.currency.quote} rate (needs books)`, units: price(top("data")), budget: false });

  // 4. Hindi summaries, batched to the listing's maxItems. Texts are seller data, passed only to the summariser.
  const line = (b: Book) =>
    `Book: ${b.title}. Price ${spec.currency.base} ${b.price}${rate !== undefined ? ` (about ${spec.currency.quote} ${convert(b.pence, rate)})` : ""}. Rating ${b.rating} of 5.${b.availability ? ` ${b.availability}.` : ""}`;
  const texts = !books.length ? [] : spec.summarize.per === "book" ? books.map(line) : [books.map(line).join("\n")];
  const summaries: (string | null)[] = texts.map(() => null);
  const batches: number[][] = [];
  for (let i = 0; i < texts.length; i += batch) batches.push(texts.slice(i, i + batch).map((_, j) => i + j));
  await Promise.all(batches.map(async (idx) => {
    const r = await buyWithFailover(lists.inference, { texts: idx.map((i) => texts[i]) }, ctx, needSummaries(idx.length));
    const got = r.ok ? (r.data as { summaries: { index: number; summary: string }[] }).summaries : undefined;
    if (r.ok && got) {
      for (const s of got) if (Number.isInteger(s.index) && s.index >= 0 && s.index < idx.length) summaries[idx[s.index]] = String(s.summary);
      facts.summarize = r.listing.name;
    } else missing.push({ what: `summary of ${idx.length} text(s)`, units: price(top("inference")), budget: !r.ok && r.budgetBlocked });
  }));
  if (!books.length && texts.length === 0 && missing.some((m) => m.what.startsWith("catalogue"))) {
    missing.push({ what: "Hindi summary (needs books)", units: BigInt(nInf) * price(top("inference")), budget: false });
  }

  // 5. Combine locally.
  run.result = {
    source: "books.toscrape.com", // the only site the scraping sellers fetch (sources.ts)
    currency: spec.currency,
    rate: rate ?? null,
    books: books.map((b, i) => ({
      title: b.title, rating: b.rating, url: b.url ?? null,
      price: { currency: spec.currency.base, amount: b.price },
      converted: rate !== undefined ? { currency: spec.currency.quote, amount: convert(b.pence, rate) } : null,
      summary_hi: spec.summarize.per === "book" ? summaries[i] : null,
    })),
    summary_hi: spec.summarize.per === "all" ? summaries[0] ?? null : null,
  };

  // Wait for background settlements so totals are final before explaining.
  for (let i = 0; i < ctx.pending.length; i++) await ctx.pending[i];

  const budgetStop = missing.some((m) => m.budget);
  run.status = !missing.length ? "done" : budgetStop ? "stopped_budget" : "failed";
  if (missing.length) {
    const needed = missing.reduce((s, m) => s + m.units, 0n);
    const short = needed - run.budget.available;
    run.stop_reason =
      `${budgetStop ? "Budget ran out." : "Some purchases failed."} Bought: ${[...facts.scrape, facts.rate && `rate from ${facts.rate}`, facts.summarize && `summaries from ${facts.summarize}`].filter(Boolean).join(", ") || "nothing"}. ` +
      `Missing: ${missing.map((m) => m.what).join(", ")}.` +
      (budgetStop ? ` About ${needed} more units are needed at listed prices; with ${run.budget.available} left, raise the budget by at least ${short > 0n ? short : 0n} units.` : "");
  }
  run.explanation = explain(run, spec, facts);
}
