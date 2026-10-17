// Generic tasks (Step 9): an ordered list of steps, each naming a capability (a registry category) and an input.
// Additive: reuses the books pipeline's ranking (rank), input mapping (adaptInput), paid call with failover
// (buyWithFailover -> attempt), budget and ledger. Candidates for a step are the category's listings that pass
// listingProblem, accept the step's input, and are within its optional max price.
import { Semaphore } from "./budget.js";
import { buyWithFailover, type Ctx, type Run } from "./executor.js";
import { adaptInput, listingProblem, rank, type Category, type Listing } from "./listing.js";
import type { Registry } from "./registry.js";
import type { PayDeps } from "./pay.js";

export const CAPABILITIES: Category[] = ["scraping", "data", "inference", "product-search"];
const MAX_STEPS = 6;
const MAX_INPUT_BYTES = 6000;

export type GenericStep = { capability: Category; input: Record<string, unknown>; max_price_units?: string };

/** Validate the request body's steps; returns a clear message for a 4xx on failure. */
export function validateSteps(x: unknown): { steps: GenericStep[] } | { error: string } {
  if (!Array.isArray(x) || x.length < 1 || x.length > MAX_STEPS) return { error: `steps must be an array of 1..${MAX_STEPS}` };
  const steps: GenericStep[] = [];
  for (const [i, s] of x.entries()) {
    if (!s || typeof s !== "object") return { error: `steps[${i}] must be an object` };
    const { capability, input, max_price_units } = s as Record<string, unknown>;
    if (!CAPABILITIES.includes(capability as Category)) return { error: `steps[${i}].capability "${String(capability)}" is unknown; use one of ${CAPABILITIES.join(", ")}` };
    if (!input || typeof input !== "object" || Array.isArray(input)) return { error: `steps[${i}].input must be an object` };
    if (JSON.stringify(input).length > MAX_INPUT_BYTES) return { error: `steps[${i}].input is larger than ${MAX_INPUT_BYTES} bytes` };
    if (max_price_units !== undefined && !/^\d{1,9}$/.test(String(max_price_units))) return { error: `steps[${i}].max_price_units must be an integer string` };
    steps.push({ capability: capability as Category, input: input as Record<string, unknown>, ...(max_price_units !== undefined ? { max_price_units: String(max_price_units) } : {}) });
  }
  return { steps };
}

export type Candidate = { name: string; price_units: string; history: string; why: string };
export type PlannedStep = {
  capability: Category;
  candidates: Candidate[];
  excluded: { name: string; reason: string }[];
  predicted: string | null;
  price_units: string;
  listings: Listing[]; // ranked, for the run (not serialised)
};

/** Candidates per step, ranked with the buyer's own rank(). No payment. */
export async function planSteps(steps: GenericStep[], registry: Registry): Promise<PlannedStep[]> {
  const byCat = new Map<Category, Listing[]>();
  for (const c of new Set(steps.map((s) => s.capability))) byCat.set(c, await registry.list(c));
  return steps.map((s) => {
    const excluded: { name: string; reason: string }[] = [];
    const ok = (byCat.get(s.capability) ?? []).filter((l) => {
      const why = listingProblem(l)
        ?? ("problem" in adaptInput(l, s.input) ? (adaptInput(l, s.input) as { problem: string }).problem : null)
        ?? (s.max_price_units !== undefined && BigInt(l.price_units) > BigInt(s.max_price_units) ? `price ${l.price_units} > max ${s.max_price_units}` : null);
      if (why) excluded.push({ name: l.name, reason: why });
      return !why;
    });
    const ranked = rank(ok);
    const history = (l: Listing) => {
      const r = l.reputation;
      return typeof r?.success_rate === "number" && (r.calls ?? 0) > 0 ? `${Math.round(r.success_rate * 100)}% of ${r.calls} calls` : "unknown, n=0";
    };
    return {
      capability: s.capability,
      candidates: ranked.map((r) => ({ name: r.listing.name, price_units: r.listing.price_units, history: history(r.listing), why: r.why })),
      excluded,
      predicted: ranked[0]?.listing.name ?? null,
      price_units: ranked[0]?.listing.price_units ?? "0",
      listings: ranked.map((r) => r.listing),
    };
  });
}

/** Leading steps a budget covers at the predicted picks' listed prices (steps run in order). */
export function coverage(plan: PlannedStep[], budget: bigint): { estimate: bigint; covered: number } {
  const estimate = plan.reduce((a, p) => a + BigInt(p.price_units), 0n);
  let left = budget, covered = 0;
  for (const p of plan) {
    if (!p.predicted || BigInt(p.price_units) > left) break;
    left -= BigInt(p.price_units);
    covered++;
  }
  return { estimate, covered };
}

export type GenericStepView = {
  capability: Category; input: Record<string, unknown>; predicted: string | null; candidates: Candidate[];
  chosen: string | null; status: "pending" | "running" | "done" | "stopped_budget" | "failed"; output: unknown; attempts: number[];
};
export type GenericRun = Run & { generic: GenericStepView[] };

/** Run steps in order through buyWithFailover. Each step's attempts are indexes into run.steps. */
export async function runGeneric(run: GenericRun, steps: GenericStep[], maxConcurrency: number, registry: Registry, deps: PayDeps): Promise<void> {
  const ctx: Ctx = {
    budget: run.budget, sem: new Semaphore(maxConcurrency), strikes: new Set(), steps: run.steps, pending: [],
    run: { id: run.run_id, onLateCharge: (o) => { run.explanation = `${run.explanation ?? ""}\nCorrection: a payment recorded as not charged was charged after all (${o.units} units, tx ${o.tx ?? "unknown"}).`; } },
    deps,
  };
  const plan = await planSteps(steps, registry);
  const { estimate } = coverage(plan, run.budget.budget);
  run.generic = steps.map((s, i) => ({ capability: s.capability, input: s.input, predicted: plan[i].predicted, candidates: plan[i].candidates, chosen: null, status: "pending", output: null, attempts: [] }));
  run.steps.push({
    service_name: "estimate", status: "estimate", units: estimate.toString(), tx_hash: null,
    reason: `${plan.map((p) => `${p.capability}: ${p.predicted ?? "no candidate"} ${p.price_units}`).join(" + ")}; budget ${run.budget.budget}`,
  });

  // Steps are independent (no output feeds another), so they run in parallel; ctx.sem caps paid calls in flight
  // at max_concurrency. Each step's attempts are recorded by matching run.steps entries to its candidates.
  const missing: { i: number; what: string; budget: boolean }[] = [];
  await Promise.all(steps.map(async (s, i) => {
    const g = run.generic[i];
    if (!plan[i].listings.length) {
      g.status = "failed";
      missing.push({ i, what: `step ${i + 1} (${s.capability}): no candidate accepts this input (${plan[i].excluded.map((e) => `${e.name}: ${e.reason}`).join("; ") || "none registered"})`, budget: false });
      return;
    }
    g.status = "running";
    const mine: number[] = [];
    const sub: Ctx = { ...ctx, steps: { push: (st: (typeof run.steps)[number]) => { mine.push(run.steps.push(st) - 1); g.attempts = [...mine]; return run.steps.length; } } as unknown as Ctx["steps"] };
    const r = await buyWithFailover(plan[i].listings, s.input, sub);
    if (r.ok) { g.status = "done"; g.chosen = r.listing.name; g.output = r.data; }
    else {
      g.status = r.budgetBlocked ? "stopped_budget" : "failed";
      missing.push({ i, what: `step ${i + 1} (${s.capability})${r.reasons.length ? `: ${r.reasons.join("; ")}` : ""}`, budget: r.budgetBlocked });
    }
  }));
  missing.sort((a, b) => a.i - b.i);
  for (let i = 0; i < ctx.pending.length; i++) await ctx.pending[i];

  const budgetStop = missing.some((m) => m.budget);
  run.status = !missing.length ? "done" : budgetStop ? "stopped_budget" : "failed";
  run.result = { outputs: run.generic.map((g) => g.output) };
  if (missing.length) run.stop_reason = `${budgetStop ? "Budget ran out." : "Some steps failed."} Missing: ${missing.map((m) => m.what).join(" | ")}`;
  run.explanation = `Generic task with ${steps.length} step(s); spent ${run.budget.spent} of ${run.budget.budget} units.`;
  const notCharged = run.steps.filter((st) => st.status === "failed_not_charged");
  if (notCharged.length) run.explanation += ` ${notCharged.length} attempt(s) failed and were not charged: ${notCharged.map((st) => `${st.service_name} (${st.reason ?? "no reason"})`).join("; ")}.`;
}
