// Live buyer tests on Base Sepolia (real USDC) and the judged-test runners behind scripts/test-*.ts.
// Usage: tsx live.ts happy | budget | price | junk | standard
// Needs Postgres, a funded buyer, and listings from REGISTRY_URL (or REGISTRY_FIXTURE=1). price and junk also
// need the adversarial seller (SELLER_ADVERSARIAL_URL, default http://localhost:4024); standard needs the
// official x402 example seller at STANDARD_URL (docs/STANDARD-CLIENT.md). A missing dependency records
// not_run, never a pass. Each run writes docs/test-results/<test>.json.
import "dotenv/config";
import { privateKeyToAccount } from "viem/accounts";
import { createPublicClient, http as viemHttp, type Hex, type PublicClient } from "viem";
import { baseSepolia } from "viem/chains";
import { x402Client, x402HTTPClient } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { EXPLORER_TX, NETWORK, RPC_URL, USDC, assertTestnetEnv, formatUsdc, requireAddress, requireEnv } from "@agent/shared";
import { db, migrate } from "@agent/shared/db";
import { reconcile } from "@agent/shared/reconcile";
import { recordTestResult } from "../../../../scripts/lib.js";
import { Budget, Semaphore } from "../budget.js";
import { realChain, usdcBalanceOf } from "../chain.js";
import { buyWithFailover, runPipeline, type Run, type Step } from "../executor.js";
import { listingsFromSchema, type Category, type Listing } from "../listing.js";
import { registryFromEnv } from "../registry.js";
import { pgStore } from "../store.js";
import type { PayDeps } from "../pay.js";
import type { TaskSpec } from "../spec.js";

assertTestnetEnv();
const MODES: Record<string, string> = { happy: "happy_path", budget: "budget", price: "price_check", junk: "junk_output", standard: "standard_client" };
const mode = process.argv[2];
const testId = MODES[mode];
if (!testId) { console.error(`usage: live.ts ${Object.keys(MODES).join("|")}`); process.exit(2); }

// A crash must not leave an older result file standing.
const crashed = (e: unknown) => {
  recordTestResult(testId, "fail", `runner crashed: ${(e as Error)?.message ?? e}`, []);
  console.error(e);
  process.exit(1);
};
process.on("uncaughtException", crashed);
process.on("unhandledRejection", crashed);

let failures = 0;
const notes: string[] = [];
const check = (ok: boolean, label: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) { failures++; notes.push(`FAIL ${label}`); } };
const txs: string[] = [];
async function finish(summary: string, status?: "not_run"): Promise<never> {
  const s = status ?? (failures ? "fail" : "pass");
  recordTestResult(testId, s, failures ? `${summary}; ${notes.join("; ")}` : summary, txs);
  console.log(`\n${s.toUpperCase()}: ${summary}`);
  await db().end().catch(() => {});
  process.exit(s === "fail" ? 1 : 0);
}
const notRun = (why: string) => finish(why, "not_run");

const account = privateKeyToAccount(requireEnv("BUYER_PRIVATE_KEY") as Hex);
const client = new x402Client();
client.register(NETWORK, new ExactEvmScheme(account));
const pub = createPublicClient({ chain: baseSepolia, transport: viemHttp(RPC_URL) });
const deps: PayDeps = { http: new x402HTTPClient(client), payer: account.address, chain: realChain(), store: pgStore };
const registry = registryFromEnv();

try { await migrate(); } catch (e) { await notRun(`database unavailable: ${(e as Error).message}`); }

const up = async (url: string) => { try { return (await fetch(new URL("/health", url), { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } };
async function listings(c: Category): Promise<Listing[]> {
  const l = await registry.list(c).catch(() => []);
  return (await Promise.all(l.map(async (x) => ((await up(x.endpoint_url)) ? x : null)))).filter(Boolean) as Listing[];
}
async function adversarial(): Promise<Listing[]> {
  const base = process.env.SELLER_ADVERSARIAL_URL ?? "http://localhost:4024";
  return listingsFromSchema(base, "scraping").catch(() => []);
}
const newRun = (budget: bigint): Run => ({ run_id: `live-${mode}-${Date.now()}`, status: "running", budget: new Budget(budget), steps: [], explanation: null, stop_reason: null, result: null, settled: Promise.resolve() });
const ctx = (b: Budget, steps: Step[], strikes = new Set<string>()) => ({ budget: b, sem: new Semaphore(1), strikes, run: { id: `live-${mode}` }, deps, steps, pending: [] });
const show = (steps: Step[]) => {
  for (const s of steps) {
    if (s.tx_hash) txs.push(s.tx_hash);
    console.log(`  ${s.status.padEnd(22)} ${s.service_name.padEnd(22)} ${s.units.padStart(6)}  ${s.tx_hash ? EXPLORER_TX + s.tx_hash : ""}${s.reason && s.status !== "paid" ? `  (${s.reason})` : ""}`);
  }
};

// Ledger rows and Transfers of this run only: start at the first block mined after we begin.
const startBlock = (await pub.getBlockNumber()) + 1n;
const bal0 = await usdcBalanceOf(account.address);
async function reconcileRun() {
  while ((await pub.getBlockNumber()) < startBlock) await new Promise((r) => setTimeout(r, 1000));
  let r = await reconcile(pub as PublicClient, account.address, startBlock);
  for (let i = 0; i < 10 && !r.match; i++) { await new Promise((res) => setTimeout(res, 2000)); r = await reconcile(pub as PublicClient, account.address, startBlock); } // RPC lag
  console.log(`reconcile: ledger ${r.ledger_total_units} = chain ${r.chain_total_units} units? difference ${r.difference_units}`);
  check(r.match && !r.on_chain_not_in_ledger.length && !r.in_ledger_not_on_chain.length, `reconciliation difference ${r.difference_units} units`);
  return r;
}

const SPEC: TaskSpec = { pages: [1, 2], rating: 5, sort: "price_asc", limit: 2, currency: { base: "GBP", quote: "INR" }, summarize: { language: "hi", per: "book" } };
const pipelineReady = async () => {
  for (const c of ["scraping", "data", "inference"] as Category[]) if (!(await listings(c)).length) await notRun(`no reachable ${c} seller in the registry; start sellers and seed the registry`);
};

if (mode === "happy") {
  await pipelineReady();
  const run = newRun(50_000n);
  await runPipeline(run, SPEC, 3, registry, deps);
  show(run.steps);
  console.log(`\n${run.explanation}\n`);
  const paid = run.steps.filter((s) => s.status === "paid" && s.tx_hash);
  check(run.status === "done", `run status ${run.status}`);
  check(paid.length >= 3, `${paid.length} paid calls with tx hashes`);
  const books = (run.result as { books?: { converted: unknown; summary_hi: string | null }[] })?.books ?? [];
  check(books.length === 2 && books.every((b) => b.converted && b.summary_hi), "2 books with INR price and Hindi summary");
  const r = await reconcileRun();
  await finish(`Task done with ${paid.length} paid calls (${run.budget.spent} units); ledger ${r.ledger_total_units} = chain ${r.chain_total_units}`);
} else if (mode === "budget") {
  await pipelineReady();
  const parts: string[] = [];
  for (const c of [1, 5]) {
    const run = newRun(12_000n);
    await runPipeline(run, SPEC, c, registry, deps);
    console.log(`\nmax_concurrency ${c}:`);
    show(run.steps);
    console.log(`  stop_reason: ${run.stop_reason}`);
    check(run.budget.spent + run.budget.reserved <= 12_000n, `c=${c}: spent ${run.budget.spent} + reserved ${run.budget.reserved} <= 12000`);
    check(run.status === "stopped_budget" && /raise the budget by at least \d+ units/.test(run.stop_reason ?? ""), `c=${c}: stopped_budget with shortfall`);
    parts.push(`c=${c} spent ${run.budget.spent}, ${run.status}`);
  }
  const r = await reconcileRun();
  await finish(`Budget 12000 units: ${parts.join("; ")}; ledger ${r.ledger_total_units} = chain ${r.chain_total_units}`);
} else if (mode === "price") {
  const bad = (await adversarial()).filter((l) => ["adversarial-overpriced", "adversarial-wrong-payto", "adversarial-wrong-asset"].includes(l.id));
  if (bad.length !== 3) await notRun("adversarial seller not reachable (SELLER_ID=adversarial PORT=4024 npm run seller)");
  for (const l of bad) {
    const b = new Budget(100_000n);
    const steps: Step[] = [];
    const r = await buyWithFailover([l], {}, ctx(b, steps));
    show(steps);
    check(!r.ok && steps.every((s) => s.status === "refused") && b.spent === 0n && b.reserved === 0n, `${l.id}: refused, nothing signed or reserved`);
  }
  await new Promise((r) => setTimeout(r, 4000));
  const bal1 = await usdcBalanceOf(account.address);
  check(bal1 === bal0, `buyer balance unchanged (${bal1 - bal0} units)`);
  await finish("Refused overpriced, wrong-payto and wrong-asset 402s from the adversarial seller before signing; 0 units moved");
} else if (mode === "junk") {
  const good = (await listings("scraping"))[0];
  const junkSvc = (await adversarial()).find((l) => l.id === "adversarial-junk");
  if (!good || !junkSvc) await notRun("need a reachable scraping seller and the adversarial seller (/junk)");
  // The adversarial /junk route listed as a cheaper seller of the same service: same schemas, lower price.
  const junk: Listing = { ...good!, id: junkSvc!.id, name: "adversarial-junk", endpoint_url: junkSvc!.endpoint_url, price_units: junkSvc!.price_units, pay_to: junkSvc!.pay_to, reputation: { calls: 0, success_rate: null, median_latency_ms: null } };
  const b = new Budget(20_000n);
  const strikes = new Set<string>();
  const steps: Step[] = [];
  const r = await buyWithFailover([junk, good!], { page: 1 }, ctx(b, steps, strikes));
  show(steps);
  const rejected = steps.find((s) => s.status === "paid_output_rejected");
  check(!!rejected?.tx_hash, "junk seller: paid_output_rejected with tx");
  check(strikes.has(junk.pay_to.toLowerCase()), "junk seller struck for the run");
  check(r.ok && r.listing.id === good!.id, "re-bought from the good seller");
  const r2 = await reconcileRun();
  await finish(`Junk output rejected (paid ${junk.price_units}, struck), re-bought from ${good!.name}; spent ${b.spent}; ledger ${r2.ledger_total_units} = chain ${r2.chain_total_units}`);
} else if (mode === "standard") {
  const url = process.env.STANDARD_URL;
  if (!url || !(await fetch(url, { signal: AbortSignal.timeout(3000) }).then((x) => x.status === 402, () => false)))
    await notRun("official x402 example seller not running; see docs/STANDARD-CLIENT.md and set STANDARD_URL");
  const payTo = requireAddress(process.env.STANDARD_PAYTO_VAR ?? "SELLER_ADVERSARIAL_ADDRESS");
  const listing: Listing = {
    id: "x402-example-weather", name: "weather", category: "data", endpoint_url: url!, method: "GET", price_units: "1000",
    network: NETWORK, asset: USDC, pay_to: payTo, input_schema: { type: "object" },
    output_schema: { type: "object", required: ["report"], properties: { report: { type: "object", required: ["weather", "temperature"] } } },
  };
  const b = new Budget(1000n);
  const steps: Step[] = [];
  const r = await buyWithFailover([listing], {}, ctx(b, steps));
  show(steps);
  check(r.ok && b.spent === 1000n, `paid the official example seller: ${r.ok ? JSON.stringify(r.data) : r.reasons.join("; ")}`);
  const r2 = await reconcileRun();
  await finish(`Buyer paid the unmodified official x402 example seller (1000 units); ledger ${r2.ledger_total_units} = chain ${r2.chain_total_units}`);
}
console.log(`buyer balance ${formatUsdc(bal0)} -> ${formatUsdc(await usdcBalanceOf(account.address))} USDC`);
