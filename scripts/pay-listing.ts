// One paid call to one named registry listing through the buyer's own pay path (buyWithFailover -> attempt),
// so the ledger row is written exactly as in a real run. Usage: tsx scripts/pay-listing.ts <service-name> '<json input>' [budget_units]
import "dotenv/config";
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, x402HTTPClient } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { NETWORK, assertTestnetEnv, requireEnv, type Hex } from "@agent/shared";
import { migrate } from "@agent/shared/db";
import { Budget, Semaphore } from "../apps/buyer/src/budget.js";
import { realChain } from "../apps/buyer/src/chain.js";
import { buyWithFailover, type Ctx } from "../apps/buyer/src/executor.js";
import { pgStore } from "../apps/buyer/src/store.js";
import type { Listing } from "../apps/buyer/src/listing.js";

assertTestnetEnv();
const [name, inputJson, budgetArg = "5000"] = process.argv.slice(2);
if (!name || !inputJson) { console.error("usage: tsx scripts/pay-listing.ts <service-name> '<json input>' [budget_units]"); process.exit(1); }

await migrate();
const account = privateKeyToAccount(requireEnv("BUYER_PRIVATE_KEY") as Hex);
const client = new x402Client();
client.register(NETWORK, new ExactEvmScheme(account));
const registry = process.env.REGISTRY_URL ?? "http://localhost:4020";
const all = ((await (await fetch(`${registry}/services`)).json()) as { services: Listing[] }).services;
const l = all.find((x) => x.name === name);
if (!l) { console.error(`no registry listing named ${name}`); process.exit(1); }

const budget = new Budget(BigInt(budgetArg));
const ctx: Ctx = {
  budget, sem: new Semaphore(1), strikes: new Set(), steps: [], pending: [], run: { id: `pay-listing-${Date.now()}` },
  deps: { http: new x402HTTPClient(client), payer: account.address, chain: realChain(), store: pgStore },
};
const r = await buyWithFailover([l], JSON.parse(inputJson), ctx);
for (const p of ctx.pending) await p;
for (const s of ctx.steps) console.log(`${s.service_name} ${s.status} ${s.units} units tx=${s.tx_hash ?? "-"}${s.reason ? ` (${s.reason})` : ""}`);
console.log(r.ok ? `output: ${JSON.stringify(r.data)}` : `not bought: ${r.reasons.join("; ")}`);
process.exit(0);
