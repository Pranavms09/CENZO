// One paid attempt against one listing: unpaid 402 -> price check -> reserve -> sign -> intent row ->
// paid call -> outcome. Exactly one ledger row per attempt. Never follows redirects, never reuses a signature.
import { decodePaymentResponseHeader, type x402HTTPClient, type PaymentRequirements } from "@x402/fetch";
import type { Address, Hex } from "viem";
import { compileLoose, errorsText } from "@agent/shared/schema";
import type { Budget } from "./budget.js";
import type { Chain } from "./chain.js";
import type { Listing } from "./listing.js";
import { checkOffer, sameOffer } from "./offer.js";
import type { LedgerRow, LedgerStatus, Store } from "./store.js";

export const GRACE_MS = 10_000;

export type PayDeps = {
  http: x402HTTPClient;
  payer: Address;
  chain: Chain;
  store: Store;
  fetch?: typeof fetch;
  now?: () => number; // ms
  sleep?: (ms: number) => Promise<void>;
  pollMs?: number;
  log?: (msg: string) => void;
};

export type Outcome = {
  status: LedgerStatus;
  ledgerId: string;
  paid: bigint;
  asked: bigint | null;
  tx: string | null;
  reason: string | null;
  data?: unknown; // present only for status "paid" with output that passed the listing's schema
  strike: boolean; // seller misbehaved (junk, charged without output, bad 402)
};

export type Attempt =
  | ({ kind: "final"; lateCheck?: Promise<void> } & Outcome)
  | { kind: "unknown"; asked: bigint; settled: Promise<Outcome & { lateCheck?: Promise<void> }> };

type Auth = { from: Address; to: Address; value: string; validBefore: string; nonce: Hex };

export type LateChargeHook = (o: { ledgerId: string; units: bigint; tx: string | null }) => void;

export async function attempt(
  l: Listing,
  input: Record<string, unknown>,
  budget: Budget,
  run: { id: string; onLateCharge?: LateChargeHook },
  d: PayDeps,
): Promise<Attempt> {
  const f = d.fetch ?? fetch;
  const now = d.now ?? Date.now;
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = d.log ?? ((m: string) => console.log(m));
  const t0 = now();

  const url = new URL(l.endpoint_url);
  const init: RequestInit = { method: l.method, redirect: "manual", headers: {} };
  if (l.method === "GET") for (const [k, v] of Object.entries(input)) url.searchParams.set(k, String(v));
  else {
    init.headers = { "content-type": "application/json" };
    init.body = JSON.stringify(input);
  }

  const base: Omit<LedgerRow, "status" | "reason"> = {
    buyer: d.payer, service_id: l.id, service_name: l.name, listed_price: l.price_units,
    asked_price: null, amount_paid: "0", tx_hash: null, latency_ms: null,
  };
  const finish = async (status: LedgerStatus, reason: string | null, extra: Partial<LedgerRow> = {}, more: Partial<Outcome> = {}): Promise<Outcome> => {
    const row: LedgerRow = { ...base, latency_ms: Math.round(now() - t0), ...extra, status, reason };
    const ledgerId = await d.store.insertLedger(row);
    log(`ledger ${status} run=${run.id} service=${l.id} paid=${row.amount_paid} tx=${row.tx_hash ?? "-"}${reason ? ` reason=${reason}` : ""}`);
    return {
      status, ledgerId, reason, paid: BigInt(row.amount_paid), tx: row.tx_hash,
      asked: row.asked_price ? BigInt(row.asked_price) : null, strike: false, ...more,
    };
  };
  // Same object as the Outcome, so a late correction (lateCheck mutates it) is visible to the caller.
  const final = (o: Outcome, lateCheck?: Promise<void>): Attempt => Object.assign(o, { kind: "final" as const, lateCheck });

  // 1. Unpaid call.
  let r1: Response;
  try {
    r1 = await f(url, { ...init, signal: AbortSignal.timeout(15_000) });
  } catch (e) {
    return final(await finish("failed_not_charged", `unpaid call failed: ${(e as Error).message}`));
  }
  if (r1.status >= 300 && r1.status < 400) return final(await finish("refused", `redirect (${r1.status}) on unpaid call; not followed`, {}, { strike: true }));
  if (r1.status !== 402) return final(await finish("refused", `expected 402, got ${r1.status}`, {}, { strike: true }));

  // 2. Price check against the listing.
  let pr;
  try {
    pr = d.http.getPaymentRequiredResponse((h) => r1.headers.get(h), await r1.json().catch(() => undefined));
  } catch (e) {
    return final(await finish("refused", `undecodable 402: ${(e as Error).message}`, {}, { strike: true }));
  }
  const chk = checkOffer(pr, l);
  if (!chk.ok) return final(await finish("refused", `price check: ${chk.reason}`, { asked_price: chk.asked ?? null }, { strike: true }));
  const offer: PaymentRequirements = chk.offer;
  const amount = BigInt(offer.amount);
  base.asked_price = offer.amount;

  // 3. Reserve the exact asked amount before signing.
  if (!budget.reserve(amount)) {
    return final(await finish("refused", `budget: would exceed: asks ${amount} units, ${budget.available} of ${budget.budget} available`));
  }

  // 4. Sign exactly the checked offer, and capture the authorisation.
  let headers: Record<string, string>;
  let auth: Auth;
  try {
    const payload = await d.http.createPaymentPayload({ ...pr, accepts: [offer] });
    if (!sameOffer(payload.accepted, offer)) throw new Error("signed offer differs from checked offer");
    auth = (payload.payload as { authorization?: Auth }).authorization!;
    if (!auth || auth.from?.toLowerCase() !== d.payer.toLowerCase() || auth.to?.toLowerCase() !== offer.payTo.toLowerCase() ||
        auth.value !== offer.amount || !/^0x[0-9a-fA-F]{64}$/.test(auth.nonce ?? "") || !/^\d+$/.test(String(auth.validBefore)))
      throw new Error("authorisation does not match the checked offer");
    headers = d.http.encodePaymentSignatureHeader(payload);
  } catch (e) {
    budget.release(amount);
    return final(await finish("refused", `not signed: ${(e as Error).message}`));
  }
  const validBefore = Number(auth.validBefore);
  try {
    await d.store.insertIntent({
      run_id: run.id, service_id: l.id, service_name: l.name, listed_price: l.price_units,
      payer: auth.from, pay_to: auth.to, nonce: auth.nonce, value: auth.value, valid_before: validBefore,
    });
  } catch (e) {
    budget.release(amount);
    return final(await finish("failed_not_charged", `intent not recorded, payment not sent: ${(e as Error).message}`));
  }
  const fromBlock = await d.chain.blockNumber().then((b) => (b > 50n ? b - 50n : 0n)).catch(() => null);

  // Chain lookups for a used authorisation.
  const findTx = async () => {
    try {
      let start: bigint;
      if (fromBlock !== null) start = fromBlock;
      else { const b = await d.chain.blockNumber(); start = b > 2000n ? b - 2000n : 0n; }
      return await d.chain.findAuthorizationTx(auth.from, auth.nonce, start);
    } catch {
      return null;
    }
  };
  const charged = async (tx: string | null, reason: string, status: LedgerStatus = "paid") => {
    budget.commit(amount);
    const o = await finish(status, reason, { amount_paid: auth.value, tx_hash: tx }, { strike: true });
    await d.store.resolveIntent(auth.nonce, "paid", tx, o.ledgerId);
    return o;
  };
  // After a not-charged result, check once more after the authorisation expires.
  const lateCheck = (o: Outcome) => (async () => {
    const wait = (validBefore * 1000 + GRACE_MS) - now();
    if (wait > 0) await sleep(wait);
    let used: boolean;
    try {
      used = await d.chain.authorizationUsed(auth.from, auth.nonce);
    } catch (e) {
      log(`late re-check failed run=${run.id} service=${l.id}: ${(e as Error).message}`);
      return;
    }
    if (!used) return;
    const tx = await findTx();
    budget.lateCharge(amount);
    await d.store.updateLedger(o.ledgerId, { status: "paid", amount_paid: auth.value, tx_hash: tx, reason: `${o.reason ?? ""}; late re-check: authorisation was used, charged` });
    await d.store.resolveIntent(auth.nonce, "paid", tx, o.ledgerId);
    o.status = "paid"; o.paid = amount; o.tx = tx;
    log(`late charge run=${run.id} service=${l.id} tx=${tx ?? "?"}`);
    run.onLateCharge?.({ ledgerId: o.ledgerId, units: amount, tx });
  })();
  const notCharged = async (reason: string) => {
    budget.release(amount);
    const o = await finish("failed_not_charged", reason);
    await d.store.resolveIntent(auth.nonce, "not_charged", null, o.ledgerId);
    return o;
  };
  // Ambiguous: hold the reservation, poll until used or expired + grace.
  const resolveAmbiguous = async (why: string) => {
    for (;;) {
      const used = await d.chain.authorizationUsed(auth.from, auth.nonce).catch(() => null);
      if (used) return await charged(await findTx(), `${why}; authorisation used on chain, no usable output`);
      if (used === false && now() > validBefore * 1000 + GRACE_MS) {
        const o = await notCharged(`${why}; authorisation expired unused`);
        return Object.assign(o, { lateCheck: lateCheck(o) });
      }
      await sleep(d.pollMs ?? 3000);
    }
  };
  const unknown = (why: string): Attempt => {
    log(`settlement unknown run=${run.id} service=${l.id}: ${why}`);
    return { kind: "unknown", asked: amount, settled: resolveAmbiguous(why) };
  };

  // 5. Paid call. Same URL only; redirects are not followed.
  let r2: Response;
  try {
    const timeoutMs = Math.min(offer.maxTimeoutSeconds, 120) * 1000;
    r2 = await f(url, { ...init, headers: { ...(init.headers as Record<string, string>), ...headers }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    return unknown(`paid call failed: ${(e as Error).message}`);
  }
  let settle: ReturnType<typeof decodePaymentResponseHeader> | null = null;
  const prh = r2.headers.get("PAYMENT-RESPONSE");
  if (prh) try { settle = decodePaymentResponseHeader(prh); } catch { settle = null; }

  if (settle?.success && settle.transaction) {
    const tx = settle.transaction;
    const body: unknown = await r2.json().catch(() => undefined);
    const verify = () => d.chain.verifyTransfer(tx as Hex, auth.from, auth.to, BigInt(auth.value)).catch(() => null);
    if (r2.status !== 200) {
      const o = await charged(tx, `charged but seller returned HTTP ${r2.status}; no usable output`);
      return final(o);
    }
    const valid = compileLoose(l.output_schema);
    budget.commit(amount);
    const ok = valid(body);
    const o = await finish(ok ? "paid" : "paid_output_rejected", ok ? null : `output rejected by listed schema: ${errorsText(valid)}`,
      { amount_paid: auth.value, tx_hash: tx }, ok ? { data: body } : { strike: true });
    await d.store.resolveIntent(auth.nonce, "paid", tx, o.ledgerId);
    // Optional receipt check in the background; flag a mismatch in the ledger.
    void verify().then(async (p) => { if (p) await d.store.updateLedger(o.ledgerId, { reason: `${o.reason ? o.reason + "; " : ""}receipt mismatch: ${p}` }); });
    return final(o);
  }
  if (r2.status === 402 || (r2.status >= 200 && r2.status < 400) || prh) {
    return unknown(`paid call returned ${r2.status}${prh ? " with unsuccessful PAYMENT-RESPONSE" : ""}`);
  }
  // Clean seller error (4xx/5xx, not 402, no PAYMENT-RESPONSE): ask the chain.
  const errBody = (await r2.text().catch(() => "")).slice(0, 200);
  let used: boolean;
  try {
    used = await d.chain.authorizationUsed(auth.from, auth.nonce);
  } catch {
    return unknown(`seller error ${r2.status}; chain check failed`);
  }
  if (used) return final(await charged(await findTx(), `seller error ${r2.status} but authorisation used on chain; no usable output`));
  const o = await notCharged(`seller error ${r2.status}: ${errBody}`);
  return final(o, lateCheck(o));
}
