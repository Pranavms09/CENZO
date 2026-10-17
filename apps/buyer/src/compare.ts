// Step 11: evidence for the plan view. Per candidate: an unpaid probe (the same first request attempt() makes,
// never signed or paid), ledger history, and a verdict. Additive: planSteps/rank are reused, not changed.
// The probe writes no ledger rows; history is read-only.
import type { PaymentRequired, PaymentRequirements } from "@x402/fetch";
import { NETWORK, USDC } from "@agent/shared";
import { db } from "@agent/shared/db";
import { adaptInput, rank, type Listing } from "./listing.js";
import { checkOffer } from "./offer.js";
import type { PlannedStep } from "./generic.js";

export const RANKING_RULE =
  "Eligible = listing valid (network, USDC, payTo, price cap, schemas) and accepts the step input; " +
  "the unpaid 402 must match the listing (network, asset, payTo, amount <= listed price). " +
  "Among eligible: lowest expected cost per valid output = price / reliability, reliability = (successes+1)/(calls+2) " +
  "from registry reputation (0.5 with no history); ties: lower median latency, then lower price.";

const PROBE_TIMEOUT_MS = 3000;
const CACHE_MS = 10_000;

export type Probe = {
  reachable: boolean;
  probe_latency_ms: number | null;
  challenge: { network: string; asset: string; pay_to: string; amount: string; scheme: string } | null;
  checks: { network_ok: boolean; asset_ok: boolean; pay_to_matches_listing: boolean; price_matches_listing: boolean };
  error: string | null;
};
export type Reliability = {
  n: number; paid: number; failed_not_charged: number; refused: number; paid_output_rejected: number;
  success_rate: number | null; median_latency_ms: number | null;
};
export type Verdict = "pick" | "eligible" | "excluded";
export type ComparedCandidate = {
  name: string; service_id: string; price_units: string; why: string; description: string;
  probe: Probe; reliability: Reliability; verdict: Verdict; reason: string | null;
};
export type ComparedStep = { candidates: ComparedCandidate[]; pick: string | null; pick_price_units: string };

export type CompareDeps = {
  fetch?: typeof fetch;
  decode: (getHeader: (h: string) => string | null, body: unknown) => PaymentRequired;
  history?: (serviceIds: string[]) => Promise<Map<string, Reliability>>;
  now?: () => number;
};

const eqAddr = (a: unknown, b: string) => typeof a === "string" && a.toLowerCase() === b.toLowerCase();
const NO_CHECKS = { network_ok: false, asset_ok: false, pay_to_matches_listing: false, price_matches_listing: false };
const cache = new Map<string, { at: number; p: Promise<Probe> }>();

/** One unpaid request, built exactly like attempt() step 1. No signing, no payment, no ledger row. */
export function probe(l: Listing, input: Record<string, unknown>, d: CompareDeps): Promise<Probe> {
  const now = d.now ?? Date.now;
  const key = `${l.id}|${l.endpoint_url}|${JSON.stringify(input)}`;
  const hit = cache.get(key);
  if (hit && now() - hit.at < CACHE_MS) return hit.p;
  const p = probeOnce(l, input, d, now);
  cache.set(key, { at: now(), p });
  return p;
}

async function probeOnce(l: Listing, input: Record<string, unknown>, d: CompareDeps, now: () => number): Promise<Probe> {
  const f = d.fetch ?? fetch;
  const url = new URL(l.endpoint_url);
  const init: RequestInit = { method: l.method, redirect: "manual", headers: {} };
  if (l.method === "GET") for (const [k, v] of Object.entries(input)) url.searchParams.set(k, String(v));
  else {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(input);
  }
  const t0 = now();
  let r: Response;
  try {
    r = await f(url, { ...init, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
  } catch (e) {
    return { reachable: false, probe_latency_ms: null, challenge: null, checks: NO_CHECKS, error: (e as Error).message };
  }
  const ms = Math.round(now() - t0);
  if (r.status !== 402) return { reachable: true, probe_latency_ms: ms, challenge: null, checks: NO_CHECKS, error: `expected 402, got ${r.status}` };
  let pr: PaymentRequired;
  try {
    pr = d.decode((h) => r.headers.get(h), await r.json().catch(() => undefined));
  } catch (e) {
    return { reachable: true, probe_latency_ms: ms, challenge: null, checks: NO_CHECKS, error: `undecodable 402: ${(e as Error).message}` };
  }
  // Show the offer the buyer would accept if one exists, else the closest (our network, else first).
  const chk = checkOffer(pr, l);
  const accepts: PaymentRequirements[] = Array.isArray(pr.accepts) ? pr.accepts : [];
  const o = chk.ok ? chk.offer : accepts.find((x) => x.network === NETWORK) ?? accepts[0];
  if (!o) return { reachable: true, probe_latency_ms: ms, challenge: null, checks: NO_CHECKS, error: chk.ok ? null : chk.reason };
  const amountOk = typeof o.amount === "string" && /^\d+$/.test(o.amount) && BigInt(o.amount) > 0n && BigInt(o.amount) <= BigInt(l.price_units);
  return {
    reachable: true,
    probe_latency_ms: ms,
    challenge: { network: o.network, asset: o.asset, pay_to: o.payTo, amount: String(o.amount), scheme: o.scheme },
    checks: {
      network_ok: o.network === NETWORK && l.network === NETWORK,
      asset_ok: eqAddr(o.asset, l.asset) && eqAddr(o.asset, USDC),
      pay_to_matches_listing: eqAddr(o.payTo, l.pay_to),
      price_matches_listing: amountOk,
    },
    // checkOffer is the run-time gate; it also checks scheme, resource host and timeout.
    error: chk.ok ? null : chk.reason,
  };
}

/** Plain reason a probe excludes a candidate, or null if the run-time price check would pass. */
export function probeReason(p: Probe): string | null {
  if (!p.reachable) return "unreachable";
  if (!p.challenge) return p.error ?? "no 402 challenge";
  if (!p.checks.network_ok) return "network mismatch";
  if (!p.checks.asset_ok) return "asset differs from listing";
  if (!p.checks.pay_to_matches_listing) return "pay_to differs from listing";
  if (!p.checks.price_matches_listing) return "price differs from listing";
  return p.error; // other checkOffer failures (scheme, host, timeout)
}

/** Ledger history per service_id. n counts every final row; median latency over paid rows, null if n < 3. */
export async function ledgerHistory(serviceIds: string[]): Promise<Map<string, Reliability>> {
  const out = new Map<string, Reliability>();
  if (!serviceIds.length) return out;
  const { rows } = await db().query<{ service_id: string; paid: string; fnc: string; refused: string; por: string; med: number | null }>(
    `SELECT service_id,
            COUNT(*) FILTER (WHERE status = 'paid') AS paid,
            COUNT(*) FILTER (WHERE status = 'failed_not_charged') AS fnc,
            COUNT(*) FILTER (WHERE status = 'refused') AS refused,
            COUNT(*) FILTER (WHERE status = 'paid_output_rejected') AS por,
            percentile_disc(0.5) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE status = 'paid' AND latency_ms IS NOT NULL) AS med
       FROM ledger_entries WHERE service_id = ANY($1::text[]) GROUP BY service_id`,
    [serviceIds],
  );
  for (const r of rows) out.set(r.service_id, reliabilityOf(Number(r.paid), Number(r.fnc), Number(r.refused), Number(r.por), r.med));
  return out;
}

export function reliabilityOf(paid: number, fnc: number, refused: number, por: number, med: number | null): Reliability {
  const n = paid + fnc + refused + por;
  return {
    n, paid, failed_not_charged: fnc, refused, paid_output_rejected: por,
    success_rate: n ? Number((paid / n).toFixed(4)) : null,
    median_latency_ms: n >= 3 ? med : null,
  };
}

const EMPTY = reliabilityOf(0, 0, 0, 0, null);

/**
 * Probe every ranked candidate of every step in parallel and give verdicts. The pick is rank()'s first among
 * probe-eligible listings: at run time buyWithFailover walks the same rank() order and its price check refuses
 * the probe-excluded ones, so the first that passes is this pick.
 */
export async function compareSteps(plan: PlannedStep[], inputs: Record<string, unknown>[], d: CompareDeps): Promise<ComparedStep[]> {
  const ids = [...new Set(plan.flatMap((p) => p.listings.map((l) => l.id)))];
  const [hist, probes] = await Promise.all([
    (d.history ?? ledgerHistory)(ids),
    Promise.all(plan.map((p, i) => Promise.all(p.listings.map((l) => {
      const a = adaptInput(l, inputs[i]);
      return "input" in a ? probe(l, a.input, d) : Promise.resolve<Probe>({ reachable: false, probe_latency_ms: null, challenge: null, checks: NO_CHECKS, error: a.problem });
    })))),
  ]);
  return plan.map((p, i) => {
    const reasons = p.listings.map((_, j) => probeReason(probes[i][j]));
    const eligible = rank(p.listings.filter((_, j) => !reasons[j]));
    const pick = eligible[0]?.listing ?? null;
    return {
      pick: pick?.name ?? null,
      pick_price_units: pick?.price_units ?? "0",
      candidates: p.listings.map((l, j) => ({
        name: l.name, service_id: l.id, price_units: l.price_units, why: p.candidates[j]?.why ?? "", description: l.description ?? "",
        probe: probes[i][j], reliability: hist.get(l.id) ?? EMPTY,
        verdict: reasons[j] ? "excluded" : l === pick ? "pick" : "eligible",
        reason: reasons[j],
      })),
    };
  });
}
