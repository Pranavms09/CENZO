// Buyer unit tests: budget invariant, price-check rejections, output rejection, failover, 3c state machine.
// Stub sellers and a mocked chain; signing uses a throwaway key; no network beyond 127.0.0.1.
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Hex, Address } from "viem";
import { x402Client, x402HTTPClient, type PaymentRequirements } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { NETWORK, USDC } from "@agent/shared";
import { Budget, Semaphore } from "../budget.js";
import { attempt, type Attempt, type PayDeps } from "../pay.js";
import { sameOffer } from "../offer.js";
import { adaptInput, maxBatch, rank, type Listing } from "../listing.js";
import type { Chain } from "../chain.js";
import { memoryStore } from "../store.js";
import { buyWithFailover, needBooks, needRate, needSummaries, type Step } from "../executor.js";
import { FAKE_TX, paidSeen, startStub, stubListing } from "./stubs.js";

let failures = 0;
const check = (ok: boolean, label: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failures++; };

// --- Budget ---------------------------------------------------------------
{
  const b = new Budget(12_000n);
  const results = await Promise.all(Array.from({ length: 100 }, async (_, i) => {
    await new Promise((r) => setTimeout(r, Math.random() * 5));
    return b.reserve(BigInt(1000 + (i % 7) * 500));
  }));
  check(b.reserved <= 12_000n && b.reserved + b.spent <= b.budget, `100 parallel reservations stay within budget (reserved ${b.reserved})`);
  check(results.filter(Boolean).length >= 1 && results.some((r) => !r), "some reservations refused");
  check(!b.reserve(0n) && !b.reserve(-1n), "zero/negative reservation refused");
  const b2 = new Budget(5000n);
  b2.reserve(3000n); b2.commit(3000n); b2.reserve(2000n); b2.release(2000n);
  check(b2.spent === 3000n && b2.reserved === 0n && b2.available === 2000n, "commit/release accounting");

  for (const n of [1, 3, 5]) {
    const s = new Semaphore(n);
    let active = 0, peak = 0;
    await Promise.all(Array.from({ length: 20 }, () => s.run(async () => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
    })));
    check(peak === n, `semaphore(${n}) peak concurrency ${peak}`);
  }
}

// --- Listing helpers --------------------------------------------------------
{
  const l = stubListing(1, "x");
  check("input" in adaptInput(l, { page: 2 }) && (adaptInput(l, { page: 2 }) as { input: Record<string, unknown> }).input.page === "2", "GET input adapted to query string");
  const alias = stubListing(1, "x", { input_schema: { type: "object", properties: { pageNumber: { type: "string" } }, required: ["pageNumber"] } });
  check("input" in adaptInput(alias, { page: 1 }), "alias page -> pageNumber");
  check("problem" in adaptInput(stubListing(1, "x"), { base: "USD" }), "incompatible input schema skipped");
  const inf = stubListing(1, "x", { method: "POST", input_schema: { type: "object", properties: { texts: { type: "array", maxItems: 2 } } } });
  check(maxBatch(inf) === 2, "maxBatch read from input_schema");
  const r = rank([
    stubListing(1, "a", { price_units: "1000", reputation: { calls: 10, success_rate: 0.2 } }),
    stubListing(1, "b", { price_units: "3000", reputation: { calls: 10, success_rate: 1 } }),
    stubListing(1, "c", { price_units: "2000" }),
  ]);
  // reliability (rate*calls+1)/(calls+2): a 3/12 -> 4000; b 11/12 -> 3272; c none -> 0.5 -> 4000. b first, a/c tie broken by price: a.
  check(r.map((x) => x.listing.id).join() === "stub-b,stub-a,stub-c", `ranking by price/reliability: ${r.map((x) => x.listing.id).join()}`);
  check(/reliability 0\.500 \(no history\)/.test(r[2].why) && /reliability 0\.917 \(100% of 10 calls\)/.test(r[0].why), `no history gives 0.5: ${r[2].why}`);
  const nul = rank([stubListing(1, "n", { reputation: { calls: 50, success_rate: null } })])[0];
  check(/0\.500/.test(nul.why), "success_rate null treated as no history");
}

// --- Payment engine against stubs -------------------------------------------
const PORT = 4931;
const server = await startStub(PORT);
const account = privateKeyToAccount(generatePrivateKey());
const client = new x402Client();
client.register(NETWORK, new ExactEvmScheme(account));
const http = new x402HTTPClient(client);

type ChainMode = { used: (nonce: Hex, calls: number) => boolean };
function mockChain(mode: ChainMode): Chain & { calls: number } {
  const c = {
    calls: 0,
    authorizationUsed: async (_f: Address, nonce: Hex) => mode.used(nonce, ++c.calls),
    findAuthorizationTx: async () => FAKE_TX as Hex,
    verifyTransfer: async () => null,
    blockNumber: async () => 1000n,
  };
  return c;
}
let clock = Date.now();
function deps(chain: Chain, store = memoryStore()): PayDeps & { store: ReturnType<typeof memoryStore> } {
  clock = Date.now(); // signer uses the real clock for validBefore; keep the virtual clock in step
  return {
    http, payer: account.address, chain, store, log: () => {},
    now: () => clock, sleep: async (ms) => { clock += ms; }, pollMs: 1000,
  };
}
const never = mockChain({ used: () => false });
const run = { id: "unit" };
const finalOf = async (a: Attempt) => (a.kind === "final" ? a : { ...(await a.settled), kind: "final" as const });

// Price-check rejections: nothing signed, nothing reserved, one refused row.
for (const name of ["overpriced", "otherpayto", "otherasset", "othernetwork", "nomatch", "longtimeout", "v1", "otherhost", "redirect"]) {
  const d = deps(never);
  const b = new Budget(100_000n);
  const before = paidSeen.length;
  const a = await attempt(stubListing(PORT, name), { page: "1" }, b, run, d);
  const row = [...d.store.ledger.values()][0];
  check(a.kind === "final" && a.status === "refused" && b.reserved === 0n && b.spent === 0n && paidSeen.length === before &&
    d.store.intents.size === 0 && d.store.ledger.size === 1 && row.amount_paid === "0",
    `refused ${name}: ${a.kind === "final" ? a.reason : a.kind}`);
}
{
  const d = deps(never);
  await attempt(stubListing(PORT, "overpriced"), { page: "1" }, new Budget(100_000n), run, d);
  const row = [...d.store.ledger.values()][0];
  check(row.listed_price === "1000" && row.asked_price === "10000", "overpriced row records listed 1000 and asked 10000");
}
// Changed offer: signed offer must equal the checked one.
{
  const o: PaymentRequirements = { scheme: "exact", network: NETWORK, asset: USDC, amount: "1000", payTo: "0x1", maxTimeoutSeconds: 60, extra: { name: "USDC", version: "2" } };
  check(sameOffer(o, { ...o, extra: { version: "2", name: "USDC" } }), "sameOffer ignores key order");
  check(!sameOffer(o, { ...o, amount: "1001" }) && !sameOffer(o, { ...o, payTo: "0x2" }) && !sameOffer(o, { ...o, extra: { name: "USDC", version: "1" } }), "sameOffer detects a changed offer");
}
// Budget refusal: asked amount does not fit.
{
  const d = deps(never);
  const b = new Budget(999n);
  const a = await finalOf(await attempt(stubListing(PORT, "good"), { page: "1" }, b, run, d));
  check(a.status === "refused" && /^budget: would exceed/.test(a.reason ?? "") && d.store.intents.size === 0, `budget refusal: ${a.reason}`);
}
// Happy: paid, data used, intent resolved.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const a = await finalOf(await attempt(stubListing(PORT, "good"), { page: "1" }, b, run, d));
  const intent = [...d.store.intents.values()][0];
  check(a.status === "paid" && a.tx === FAKE_TX && (a.data as { ok: boolean })?.ok === true && b.spent === 1000n && b.reserved === 0n &&
    intent.state === "paid" && intent.value === "1000", "paid: data used, spent 1000, intent paid");
}
// Junk output: paid_output_rejected, data not used.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const a = await finalOf(await attempt(stubListing(PORT, "junk"), { page: "1" }, b, run, d));
  check(a.status === "paid_output_rejected" && a.data === undefined && a.strike && b.spent === 1000n && a.tx === FAKE_TX, `junk rejected: ${a.reason}`);
}
// Charged but error status: paid, no output, strike.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const a = await finalOf(await attempt(stubListing(PORT, "charged500"), { page: "1" }, b, run, d));
  check(a.status === "paid" && a.data === undefined && a.strike && b.spent === 1000n, "charged with 500: paid, output unusable");
}
// Clean error, unused: failed_not_charged, released; late re-check finds nothing.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const a = await attempt(stubListing(PORT, "error500"), { page: "1" }, b, run, d);
  check(a.kind === "final" && a.status === "failed_not_charged" && b.reserved === 0n && b.spent === 0n, "clean error, unused: not charged, released");
  if (a.kind === "final") await a.lateCheck;
  const row = [...d.store.ledger.values()][0];
  check(row.status === "failed_not_charged" && [...d.store.intents.values()][0].state === "not_charged", "late re-check: still not charged");
}
// Clean error, used: paid.
{
  const d = deps(mockChain({ used: () => true }));
  const b = new Budget(5000n);
  const a = await finalOf(await attempt(stubListing(PORT, "error500"), { page: "1" }, b, run, d));
  check(a.status === "paid" && a.tx === FAKE_TX && b.spent === 1000n && a.data === undefined, "clean error, used on chain: paid, output unusable");
}
// Clean error, late-used: corrected to paid after validBefore + 10s.
{
  // First chain check (right after the seller error) says unused; the late re-check says used.
  const d = deps(mockChain({ used: (_n, calls) => calls >= 2 }));
  const b = new Budget(5000n);
  let late = 0n;
  const a = await attempt(stubListing(PORT, "error500"), { page: "1" }, b, { id: "unit", onLateCharge: (o) => { late = o.units; } }, d);
  check(a.kind === "final" && a.status === "failed_not_charged" && b.reserved === 0n, "late-used: first not charged");
  if (a.kind === "final") await a.lateCheck;
  const row = [...d.store.ledger.values()][0];
  check(row.status === "paid" && row.amount_paid === "1000" && row.tx_hash === FAKE_TX && /late re-check/.test(row.reason ?? "") &&
    b.spent === 1000n && late === 1000n && d.store.ledger.size === 1, "late-used: same row corrected to paid, spent moved");
}
// Ambiguous (402 after paying): reservation held, then used -> paid.
{
  const d = deps(mockChain({ used: (_n, calls) => calls >= 3 }));
  const b = new Budget(5000n);
  const a = await attempt(stubListing(PORT, "fac402"), { page: "1" }, b, run, d);
  check(a.kind === "unknown" && b.reserved === 1000n, "ambiguous: settlement_unknown, reservation held");
  const o = await finalOf(a);
  check(o.status === "paid" && b.spent === 1000n && b.reserved === 0n && d.store.ledger.size === 1, "ambiguous then used: paid");
}
// Ambiguous, never used: held until validBefore + 10s, then not charged.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const start = clock;
  const a = await attempt(stubListing(PORT, "fac402"), { page: "1" }, b, run, d);
  const o = await finalOf(a);
  const intent = [...d.store.intents.values()][0];
  check(o.status === "failed_not_charged" && b.reserved === 0n && b.spent === 0n && clock > intent.valid_before * 1000 + 10_000 && clock > start,
    "ambiguous never used: released only after validBefore + 10s");
}
// Every retry signs a new authorisation.
{
  const d = deps(never);
  const b = new Budget(5000n);
  await attempt(stubListing(PORT, "error500"), { page: "1" }, b, run, d);
  await attempt(stubListing(PORT, "error500"), { page: "1" }, b, run, d);
  check(new Set([...d.store.intents.keys()]).size === 2, "two attempts, two distinct nonces");
}
// Failover: junk seller first, good seller second; junk struck.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const strikes = new Set<string>();
  const junk = stubListing(PORT, "junk", { price_units: "1000" });
  const good = stubListing(PORT, "good2", { price_units: "1000", reputation: { calls: 0, success_rate: null, median_latency_ms: 9999 } });
  junk.reputation = { calls: 0, success_rate: null, median_latency_ms: 1 }; // junk ranks first
  const res = await buyWithFailover([junk, good], { page: 1 }, { budget: b, sem: new Semaphore(1), strikes, run: { id: "unit" }, deps: d, steps: [], pending: [] });
  check(res.ok && res.listing.id === "stub-good2" && strikes.has(junk.pay_to.toLowerCase()) && b.spent === 2000n &&
    [...d.store.ledger.values()].map((r) => r.status).join() === "paid_output_rejected,paid", "failover: junk rejected and struck, re-bought from good seller");
}

// Not-charged failure: one retry with a fresh signature, seller not struck.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const strikes = new Set<string>();
  const res = await buyWithFailover([stubListing(PORT, "error500")], { page: 1 }, { budget: b, sem: new Semaphore(1), strikes, run: { id: "unit" }, deps: d, steps: [], pending: [] });
  check(!res.ok && d.store.intents.size === 2 && strikes.size === 0 && b.reserved === 0n && b.spent === 0n, "not-charged failure retried once, not struck");
}

// Unreadable output: passes the listed schema, lacks what the pipeline needs -> paid_output_rejected, struck, fail over.
{
  const d = deps(never);
  const b = new Budget(5000n);
  const strikes = new Set<string>();
  const loose = { output_schema: { type: "object" } };
  const bad = stubListing(PORT, "nobooks", { ...loose, reputation: { calls: 0, success_rate: null, median_latency_ms: 1 } });
  const good = stubListing(PORT, "books", { ...loose, reputation: { calls: 0, success_rate: null, median_latency_ms: 9 } });
  const steps: Step[] = [];
  const res = await buyWithFailover([bad, good], { page: 1 }, { budget: b, sem: new Semaphore(1), strikes, run: { id: "unit" }, deps: d, steps, pending: [] }, needBooks);
  const rows = [...d.store.ledger.values()];
  check(res.ok && res.listing.id === "stub-books" && strikes.has(bad.pay_to.toLowerCase()) && b.spent === 2000n &&
    rows.map((r) => r.status).join() === "paid_output_rejected,paid" && /output unusable: no books/.test(rows[0].reason ?? "") &&
    steps[0].status === "paid_output_rejected" && rows.length === 2, "unreadable output: rejected (same row), struck, re-bought");
  check(needRate({ rate: 0 }) !== null && needRate({ rate: 83.1 }) === null, "needRate");
  check(needSummaries(2)({ summaries: [{ index: 0, summary: "x" }] }) !== null && needSummaries(2)({ summaries: [{ index: 0, summary: "a" }, { index: 1, summary: "b" }] }) === null, "needSummaries checks every text");
}

server.close();
console.log(failures ? `\n${failures} check(s) FAILED` : "\nALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
