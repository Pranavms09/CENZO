// Live buyer tests on Base Sepolia (real USDC). Needs local sellers on 4021-4023, Postgres, funded buyer,
// and fixtures/services.json. Usage: tsx live.ts happy | budget | price | junk
import "dotenv/config";
import express from "express";
import { privateKeyToAccount } from "viem/accounts";
import { createPublicClient, http as viemHttp, parseAbiItem, type Address, type Hex } from "viem";
import { baseSepolia } from "viem/chains";
import { x402Client, x402HTTPClient } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactEvmScheme as ServerScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { EXPLORER_TX, FACILITATOR_URL, NETWORK, RPC_URL, USDC, USDC_EIP712, assertTestnetEnv, formatUsdc, requireAddress, requireEnv } from "@agent/shared";
import { db, migrate } from "@agent/shared/db";
import { Budget, Semaphore } from "../budget.js";
import { realChain, usdcBalanceOf } from "../chain.js";
import { buyWithFailover, runPipeline, type Run } from "../executor.js";
import { fixtureRegistry } from "../registry.js";
import { pgStore, type Store } from "../store.js";
import type { Listing } from "../listing.js";
import type { PayDeps } from "../pay.js";
import type { TaskSpec } from "../spec.js";
import { startStub, stubListing } from "./stubs.js";

assertTestnetEnv();
await migrate();
let failures = 0;
const check = (ok: boolean, label: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failures++; };

const account = privateKeyToAccount(requireEnv("BUYER_PRIVATE_KEY") as Hex);
const client = new x402Client();
client.register(NETWORK, new ExactEvmScheme(account));
const chain = realChain();
const pub = createPublicClient({ chain: baseSepolia, transport: viemHttp(RPC_URL) });

// Store wrapper that remembers the rows this test wrote, for reconciliation.
const ids: string[] = [];
const store: Store = { ...pgStore, insertLedger: async (r) => { const id = await pgStore.insertLedger(r); ids.push(id); return id; } };
const deps: PayDeps = { http: new x402HTTPClient(client), payer: account.address, chain, store };

const SPEC: TaskSpec = { pages: [1, 2], rating: 5, sort: "price_asc", limit: 2, currency: { base: "GBP", quote: "INR" }, summarize: { language: "hi", per: "book" } };
const newRun = (budget: bigint): Run => ({ run_id: `live-${Date.now()}`, status: "running", budget: new Budget(budget), steps: [], explanation: null, stop_reason: null, result: null, settled: Promise.resolve() });

const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
async function reconcile(fromBlock: bigint) {
  // Wait until the chain shows every paid row (public RPC can lag), then compare sums to the unit.
  const ledger = (await db().query<{ s: string | null; n: string }>(
    `SELECT COALESCE(SUM(amount_paid::numeric),0)::text AS s, COUNT(*) FILTER (WHERE amount_paid <> '0')::text AS n FROM ledger_entries WHERE id = ANY($1::uuid[])`, [ids])).rows[0];
  let chainSum = 0n, n = 0;
  for (let i = 0; i < 15; i++) {
    const logs = await pub.getLogs({ address: USDC, event: transfer, args: { from: account.address }, fromBlock, toBlock: "latest" });
    chainSum = logs.reduce((s, l) => s + l.args.value!, 0n); n = logs.length;
    if (chainSum >= BigInt(ledger.s ?? "0")) break;
    await new Promise((r) => setTimeout(r, 2000));
  }
  console.log(`reconcile: ledger ${ledger.s} units in ${ledger.n} paid rows, chain ${chainSum} units in ${n} Transfers`);
  check(chainSum === BigInt(ledger.s ?? "0"), "reconciliation: chain Transfers out of buyer == ledger amount_paid");
}

function show(run: Run) {
  for (const s of run.steps) console.log(`  ${s.status.padEnd(22)} ${s.service_name.padEnd(14)} ${s.units.padStart(6)}  ${s.tx_hash ? EXPLORER_TX + s.tx_hash : ""}${s.reason && s.status !== "paid" ? `  (${s.reason})` : ""}`);
  console.log(`  status=${run.status} spent=${run.budget.spent} reserved=${run.budget.reserved}`);
}

const mode = process.argv[2];
const startBlock = await pub.getBlockNumber();
const bal0 = await usdcBalanceOf(account.address);
const registry = fixtureRegistry();

if (mode === "happy") {
  const run = newRun(50_000n);
  await runPipeline(run, SPEC, 3, registry, deps);
  show(run);
  console.log(`\n${run.explanation}\n`);
  console.log(JSON.stringify(run.result, null, 2));
  const paid = run.steps.filter((s) => s.status === "paid" && s.tx_hash);
  check(run.status === "done", `run status done (${run.status})`);
  check(paid.length >= 3, `${paid.length} paid calls with tx hashes`);
  const books = (run.result as { books: { converted: unknown; summary_hi: string | null }[] }).books;
  check(books.length === 2 && books.every((b) => b.converted && b.summary_hi), "2 books with INR price and Hindi summary");
  check(run.steps.filter((s) => s.service_name === "summarize-hi" && s.status === "paid").length === 1, "2 texts summarised in 1 paid batched call");
  await reconcile(startBlock);
} else if (mode === "budget") {
  for (const c of [1, 5]) {
    const run = newRun(12_000n);
    await runPipeline(run, SPEC, c, registry, deps);
    console.log(`\nmax_concurrency ${c}:`);
    show(run);
    console.log(`  stop_reason: ${run.stop_reason}`);
    check(run.budget.spent <= 12_000n && run.budget.spent + run.budget.reserved <= 12_000n, `c=${c}: spent ${run.budget.spent} <= 12000`);
    check(run.status === "stopped_budget" && /raise the budget by at least \d+ units/.test(run.stop_reason ?? ""), `c=${c}: stopped_budget with shortfall`);
    check(/Budget ran out/.test(run.explanation ?? ""), `c=${c}: explanation states budget stop`);
  }
  await reconcile(startBlock);
} else if (mode === "price") {
  const port = 4932;
  const srv = await startStub(port);
  for (const name of ["overpriced", "otherpayto"]) {
    const b = new Budget(100_000n);
    const r = await buyWithFailover([stubListing(port, name)], { page: 1 }, { budget: b, sem: new Semaphore(1), strikes: new Set(), run: { id: "live-price" }, deps, steps: [], pending: [] });
    check(!r.ok && b.spent === 0n && b.reserved === 0n, `${name}: refused (${!r.ok ? r.reasons.join("; ") : "bought!"})`);
  }
  srv.close();
  await new Promise((r) => setTimeout(r, 4000));
  check((await usdcBalanceOf(account.address)) === bal0, "buyer balance unchanged");
  await reconcile(startBlock);
} else if (mode === "junk") {
  // Real x402 seller (same SDK as ours) that settles, then returns schema-breaking output.
  const payTo = requireAddress("SELLER_ADVERSARIAL_ADDRESS");
  const rs = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR_URL })).register(NETWORK, new ServerScheme());
  const app = express();
  app.use(paymentMiddleware({ "GET /books": { accepts: [{ scheme: "exact", price: { amount: "1000", asset: USDC, extra: { ...USDC_EIP712 } }, network: NETWORK, payTo, maxTimeoutSeconds: 60 }], description: "junk", mimeType: "application/json" } }, rs));
  app.get("/books", (_q, res) => res.json({ page: 1, books: "trust me" }));
  const srv = await new Promise<import("node:http").Server>((r) => { const s = app.listen(4933, "127.0.0.1", () => r(s)); });
  const good = (await registry.list("scraping"))[0];
  const junk: Listing = { ...good, id: "junk-books", name: "junk-books", endpoint_url: "http://127.0.0.1:4933/books", price_units: "1000", pay_to: payTo };
  const b = new Budget(20_000n);
  const strikes = new Set<string>();
  const steps: Run["steps"] = [];
  const r = await buyWithFailover([junk, good], { page: 1 }, { budget: b, sem: new Semaphore(1), strikes, run: { id: "live-junk" }, deps, steps, pending: [] });
  for (const s of steps) console.log(`  ${s.status.padEnd(22)} ${s.service_name.padEnd(12)} ${s.units.padStart(6)} ${s.tx_hash ? EXPLORER_TX + s.tx_hash : ""} ${s.reason ?? ""}`);
  check(steps[0]?.status === "paid_output_rejected" && !!steps[0]?.tx_hash, "junk seller: paid_output_rejected with tx");
  check(strikes.has(payTo.toLowerCase()), "junk seller struck");
  check(r.ok && r.listing.id === good.id && steps[1]?.status === "paid", "re-bought from good seller");
  check(b.spent === 6000n, `spent ${b.spent} = 1000 junk + 5000 good`);
  srv.close();
  await reconcile(startBlock);
} else if (mode === "standard") {
  // Unmodified official x402 v2 example seller (coinbase/x402 examples/typescript/servers/express), see docs/STANDARD-CLIENT.md.
  const url = process.env.STANDARD_URL ?? "http://localhost:4021/weather";
  const payTo = requireAddress(process.env.STANDARD_PAYTO_VAR ?? "SELLER_ADVERSARIAL_ADDRESS");
  const listing: Listing = {
    id: "x402-example-weather", name: "weather", category: "data", endpoint_url: url, method: "GET", price_units: "1000",
    network: NETWORK, asset: USDC, pay_to: payTo, input_schema: { type: "object" },
    output_schema: { type: "object", required: ["report"], properties: { report: { type: "object", required: ["weather", "temperature"] } } },
  };
  const b = new Budget(1000n);
  const steps: Run["steps"] = [];
  const r = await buyWithFailover([listing], {}, { budget: b, sem: new Semaphore(1), strikes: new Set(), run: { id: "live-standard" }, deps, steps, pending: [] });
  for (const s of steps) console.log(`  ${s.status} ${s.units} ${s.tx_hash ? EXPLORER_TX + s.tx_hash : ""} ${s.reason ?? ""}`);
  check(r.ok && b.spent === 1000n && !!steps.at(-1)?.tx_hash, `paid the official example seller: ${r.ok ? JSON.stringify(r.data) : r.reasons.join("; ")}`);
  await reconcile(startBlock);
} else {
  console.error("usage: live.ts happy|budget|price|junk|standard");
  process.exit(2);
}

const bal1 = await usdcBalanceOf(account.address);
console.log(`buyer balance ${formatUsdc(bal0)} -> ${formatUsdc(bal1)} USDC (delta ${bal1 - bal0} units)`);
await db().end();
console.log(failures ? `\n${failures} check(s) FAILED` : "\nALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
