// Price check: compare a decoded 402 with the registry listing before anything is signed or reserved.
import type { PaymentRequired, PaymentRequirements } from "@x402/fetch";
import { NETWORK, USDC } from "@agent/shared";
import { MAX_PRICE_UNITS, type Listing } from "./listing.js";

export const MAX_TIMEOUT_SECONDS = 300;

export type OfferCheck = { ok: true; offer: PaymentRequirements } | { ok: false; reason: string; asked?: string };

const eqAddr = (a: unknown, b: string) => typeof a === "string" && a.toLowerCase() === b.toLowerCase();

/** Problems with one `accepts` entry against the listing; empty array means it matches. */
function offerProblems(o: PaymentRequirements, l: Listing): string[] {
  const p: string[] = [];
  if (o.scheme !== "exact") p.push(`scheme ${o.scheme}`);
  if (o.network !== NETWORK || l.network !== NETWORK) p.push(`network ${o.network}`);
  if (!eqAddr(o.asset, l.asset) || !eqAddr(o.asset, USDC)) p.push(`asset ${o.asset} (listed ${l.asset})`);
  if (!eqAddr(o.payTo, l.pay_to)) p.push(`payTo ${o.payTo} differs from listed ${l.pay_to}`);
  if (typeof o.amount !== "string" || !/^\d+$/.test(o.amount)) p.push(`amount ${o.amount} not an integer string`);
  else {
    const a = BigInt(o.amount);
    if (a <= 0n) p.push("amount is zero");
    if (a > BigInt(l.price_units)) p.push(`asks ${o.amount} units, listed ${l.price_units}`);
    if (a > MAX_PRICE_UNITS) p.push(`asks ${o.amount} units, above cap ${MAX_PRICE_UNITS}`);
  }
  if (!Number.isInteger(o.maxTimeoutSeconds) || o.maxTimeoutSeconds <= 0 || o.maxTimeoutSeconds > MAX_TIMEOUT_SECONDS)
    p.push(`maxTimeoutSeconds ${o.maxTimeoutSeconds}`);
  return p;
}

export function checkOffer(pr: PaymentRequired, l: Listing): OfferCheck {
  if (pr.x402Version !== 2) return { ok: false, reason: `x402Version ${pr.x402Version}, need 2` };
  let host: string;
  try {
    host = new URL(pr.resource?.url ?? "").host;
  } catch {
    return { ok: false, reason: "402 has no valid resource.url" };
  }
  if (host !== new URL(l.endpoint_url).host) return { ok: false, reason: `resource host ${host} differs from listed ${new URL(l.endpoint_url).host}` };
  if (!Array.isArray(pr.accepts) || pr.accepts.length === 0) return { ok: false, reason: "402 has no accepts" };

  const all = pr.accepts.map((o) => ({ o, p: offerProblems(o, l) }));
  const match = all.find((x) => x.p.length === 0);
  if (match) return { ok: true, offer: match.o };
  // Report the closest offer (the one on our network, else the first).
  const near = all.find((x) => x.o.network === NETWORK) ?? all[0];
  return { ok: false, reason: `no acceptable offer: ${near.p.join("; ")}`, asked: /^\d+$/.test(near.o.amount ?? "") ? near.o.amount : undefined };
}

const canon = (v: unknown): string =>
  v && typeof v === "object" && !Array.isArray(v)
    ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(",")}}`
    : JSON.stringify(v);

/** Exact equality of two offers (the signed one must be exactly the checked one). */
export function sameOffer(a: PaymentRequirements, b: PaymentRequirements): boolean {
  const norm = (o: PaymentRequirements) => canon({ ...o, asset: o.asset?.toLowerCase(), payTo: o.payTo?.toLowerCase(), extra: o.extra ?? {} });
  return norm(a) === norm(b);
}
