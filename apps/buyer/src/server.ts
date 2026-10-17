// Buyer API. POST /tasks spends testnet money, so it is capped (budget per task, concurrent runs, per-IP rate)
// instead of protected by a browser token (no secret may live in the frontend).
import "dotenv/config";
import express from "express";
import { randomUUID } from "node:crypto";
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, x402HTTPClient } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { NETWORK, assertTestnetEnv, requireEnv, type Hex } from "@agent/shared";
import { migrate } from "@agent/shared/db";
import { Budget } from "./budget.js";
import { realChain } from "./chain.js";
import { runPipeline, type Run } from "./executor.js";
import { registryFromEnv } from "./registry.js";
import { parseTask, validateSpec } from "./spec.js";
import { pgStore } from "./store.js";
import { recoverIntents } from "./recover.js";
import { devConsoleEnabled, mountDev } from "./dev.js";
import type { PayDeps } from "./pay.js";
import { coverage, planSteps, runGeneric, validateSteps, type GenericRun } from "./generic.js";
import { compareSteps, RANKING_RULE } from "./compare.js";
import { EXAMPLES, SUPPORTED_SOURCES, unsupportedSource } from "./sources.js";
import type { GenericStep } from "./generic.js";

assertTestnetEnv();

const intEnv = (name: string, def: number) => {
  const v = Number(process.env[name] ?? def);
  if (!Number.isInteger(v) || v < 1) { console.error(`FATAL: ${name} must be a positive integer`); process.exit(1); }
  return v;
};
const MAX_TASK_BUDGET = BigInt(intEnv("MAX_TASK_BUDGET_UNITS", 200_000));
const MAX_RUNS = intEnv("MAX_CONCURRENT_RUNS", 3);
const RATE_PER_MIN = intEnv("TASKS_PER_IP_PER_MIN", 5);
const MAX_CONCURRENCY = 10;
const PORT = Number(process.env.PORT ?? 4030);
const CORS = (process.env.CORS_ORIGINS ?? "*").split(",").map((s) => s.trim()).filter(Boolean);

const account = privateKeyToAccount(requireEnv("BUYER_PRIVATE_KEY") as Hex);
const client = new x402Client();
client.register(NETWORK, new ExactEvmScheme(account));
const deps: PayDeps = { http: new x402HTTPClient(client), payer: account.address, chain: realChain(), store: pgStore };
const registry = registryFromEnv();
const geminiKey = process.env.GEMINI_API_KEY;

await migrate();
void recoverIntents(deps).catch((e) => console.error(`intent recovery failed: ${(e as Error).message}`));

const runs = new Map<string, Run>();
let active = 0;
const hits = new Map<string, number[]>();

const app = express();
app.set("trust proxy", 1); // Render sits behind one proxy; req.ip is the client
app.use(express.json({ limit: "16kb" }));
app.use((req, res, next) => {
  const o = req.header("origin");
  if (CORS.includes("*") || !process.env.CORS_ORIGINS) {
    res.setHeader("Access-Control-Allow-Origin", o ?? "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
    if (o) res.setHeader("Vary", "Origin");
  } else if (o && CORS.includes(o)) {
    res.setHeader("Access-Control-Allow-Origin", o);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
  }
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

app.get("/health", (_req, res) => res.json({ ok: true, buyer: account.address, network: NETWORK, active_runs: active }));
if (devConsoleEnabled()) mountDev(app, account.address, registry);

const view = (r: Run) => ({
  run_id: r.run_id,
  status: r.status,
  budget_units: r.budget.budget.toString(),
  reserved_units: r.budget.reserved.toString(),
  spent_units: r.budget.spent.toString(),
  steps: r.steps.map((s) => ({ service_name: s.service_name, status: s.status, units: s.units, tx_hash: s.tx_hash, reason: s.reason ?? null })),
  explanation: r.explanation,
  stop_reason: r.stop_reason,
  result: r.result,
  // Generic runs only (POST /tasks/generic); books runs keep the exact previous shape.
  ...("generic" in r ? { generic: (r as GenericRun).generic } : {}),
});

app.get("/tasks/:id", (req, res) => {
  const r = runs.get(req.params.id);
  if (!r) return res.status(404).json({ error: "not_found" });
  res.json(view(r));
});

app.post("/tasks", async (req, res) => {
  // Per-IP rate limit (sliding minute).
  const ip = req.ip ?? "?";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= RATE_PER_MIN) return res.status(429).json({ error: "rate_limited" });
  recent.push(now);
  hits.set(ip, recent);

  const { task, budget_units, max_concurrency, spec } = req.body ?? {};
  if (typeof budget_units !== "string" && typeof budget_units !== "number") return res.status(400).json({ error: "budget_units required (integer string)" });
  if (!/^\d+$/.test(String(budget_units))) return res.status(400).json({ error: "budget_units must be a non-negative integer" });
  const budget = BigInt(String(budget_units));
  if (budget <= 0n || budget > MAX_TASK_BUDGET) return res.status(400).json({ error: `budget_units must be 1..${MAX_TASK_BUDGET}` });
  const conc = max_concurrency ?? 3;
  if (!Number.isInteger(conc) || conc < 1 || conc > MAX_CONCURRENCY) return res.status(400).json({ error: `max_concurrency must be 1..${MAX_CONCURRENCY}` });
  if (spec === undefined && (typeof task !== "string" || !task.trim() || task.length > 2000)) return res.status(400).json({ error: "task (1..2000 chars) or spec required" });
  // Step 13 guard: a named site no seller fetches is refused before the parser, any run, reservation or ledger row.
  if (spec === undefined) {
    const bad = unsupportedSource(task);
    if (bad) return res.status(422).json(bad);
  }
  if (active >= MAX_RUNS) return res.status(429).json({ error: "too_many_runs", detail: `at most ${MAX_RUNS} runs at once` });

  // Spec: structured override, else LLM parse (parsing only; never spending decisions).
  active++;
  let parsed;
  try {
    if (spec !== undefined) parsed = validateSpec(spec);
    else if (!geminiKey) parsed = { error: "no task parser configured; send a structured spec" };
    else parsed = await parseTask(task, geminiKey);
  } catch (e) {
    parsed = { error: (e as Error).message };
  }
  if ("error" in parsed) {
    active--;
    return res.status(422).json({ error: "bad_task", detail: parsed.error });
  }
  if ("unsupported" in parsed) {
    active--;
    return res.status(422).json({
      error: "unsupported_request",
      message: `No registered agent can do: ${parsed.unsupported.join("; ")}. Nothing was bought.`,
      ignored: parsed.unsupported,
      supported: Object.values(SUPPORTED_SOURCES).flat().map((x) => x.domain).filter((d) => d !== "local"),
      examples: EXAMPLES,
    });
  }
  if ("product" in parsed) {
    // Product search reuses the generic runner (rank, pay-and-call, budget, ledger). active is already counted.
    return res.status(202).json({ run_id: launchGeneric([{ capability: "product-search", input: parsed.product }], budget, conc), kind: "product_search", query: parsed.product });
  }

  const run: Run = {
    run_id: randomUUID(), status: "running", budget: new Budget(budget), steps: [], explanation: null, stop_reason: null, result: null,
    settled: Promise.resolve(),
  };
  runs.set(run.run_id, run);
  console.log(`run ${run.run_id} start budget=${budget} concurrency=${conc}`);
  run.settled = runPipeline(run, parsed.spec, conc, registry, deps)
    .catch((e) => {
      run.status = "failed";
      run.stop_reason = `internal error: ${(e as Error).message}`;
      console.error(`run ${run.run_id} failed: ${(e as Error).message}`);
    })
    .finally(() => {
      active--;
      console.log(`run ${run.run_id} ${run.status} spent=${run.budget.spent} reserved=${run.budget.reserved}`);
    });
  res.status(202).json({ run_id: run.run_id });
});

// ---- Generic tasks (additive). Same caps as POST /tasks: per-IP rate, budget cap, concurrent runs.
const MAX_GENERIC_CONCURRENCY = 5;
const rateLimited = (ip: string): boolean => {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (recent.length >= RATE_PER_MIN) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
};
const parseBudget = (v: unknown): bigint | string => {
  if (typeof v !== "string" && typeof v !== "number") return "budget_units required (integer string)";
  if (!/^\d+$/.test(String(v))) return "budget_units must be a non-negative integer";
  const b = BigInt(String(v));
  return b <= 0n || b > MAX_TASK_BUDGET ? `budget_units must be 1..${MAX_TASK_BUDGET}` : b;
};

// Read-only plan: candidates, predicted pick (the buyer's own rank()), estimate and budget coverage. No payment.
app.post("/tasks/plan", async (req, res) => {
  const v = validateSteps(req.body?.steps);
  if ("error" in v) return res.status(400).json({ error: "bad_steps", detail: v.error });
  const budget = req.body?.budget_units === undefined ? null : parseBudget(req.body.budget_units);
  if (typeof budget === "string") return res.status(400).json({ error: budget });
  try {
    const plan = await planSteps(v.steps, registry);
    const { estimate, covered } = coverage(plan, budget ?? 0n);
    // Unpaid probes + ledger history: no signing, no payment, no ledger rows.
    const compared = await compareSteps(plan, v.steps.map((s) => s.input), { decode: (h, b) => deps.http.getPaymentRequiredResponse(h, b) });
    res.json({
      steps: plan.map(({ listings, ...p }, i) => ({ ...p, pick: compared[i].pick, pick_price_units: compared[i].pick_price_units, comparison: compared[i].candidates })),
      ranking_rule: RANKING_RULE,
      estimate_units: estimate.toString(),
      budget_units: budget?.toString() ?? null,
      covered_steps: budget === null ? null : covered,
      budget_covers: budget === null ? null : covered === plan.length,
    });
  } catch (e) {
    res.status(502).json({ error: "registry_unavailable", detail: (e as Error).message });
  }
});

app.post("/tasks/generic", async (req, res) => {
  if (rateLimited(req.ip ?? "?")) return res.status(429).json({ error: "rate_limited" });
  const budget = parseBudget(req.body?.budget_units);
  if (typeof budget === "string") return res.status(400).json({ error: budget });
  const conc = req.body?.max_concurrency ?? 3;
  if (!Number.isInteger(conc) || conc < 1 || conc > MAX_GENERIC_CONCURRENCY) return res.status(400).json({ error: `max_concurrency must be 1..${MAX_GENERIC_CONCURRENCY}` });
  const v = validateSteps(req.body?.steps);
  if ("error" in v) return res.status(400).json({ error: "bad_steps", detail: v.error });
  if (active >= MAX_RUNS) return res.status(429).json({ error: "too_many_runs", detail: `at most ${MAX_RUNS} runs at once` });

  active++;
  res.status(202).json({ run_id: launchGeneric(v.steps, budget, conc) });
});

/** Start a generic run in the background; the caller has already counted it in `active`. */
function launchGeneric(steps: GenericStep[], budget: bigint, conc: number): string {
  const run: GenericRun = {
    run_id: randomUUID(), status: "running", budget: new Budget(budget), steps: [], explanation: null, stop_reason: null, result: null,
    settled: Promise.resolve(), generic: [],
  };
  runs.set(run.run_id, run);
  console.log(`generic run ${run.run_id} start budget=${budget} steps=${steps.length} concurrency=${conc}`);
  run.settled = runGeneric(run, steps, conc, registry, deps)
    .catch((e) => {
      run.status = "failed";
      run.stop_reason = `internal error: ${(e as Error).message}`;
      console.error(`generic run ${run.run_id} failed: ${(e as Error).message}`);
    })
    .finally(() => {
      active--;
      console.log(`generic run ${run.run_id} ${run.status} spent=${run.budget.spent} reserved=${run.budget.reserved}`);
    });
  return run.run_id;
}

// What the agents can fetch, per capability (Step 13). The dashboard joins this with the registry's GET /services.
app.get("/sources", (_req, res) => res.json({ sources: SUPPORTED_SOURCES, examples: EXAMPLES }));

app.listen(PORT, () => console.log(`buyer API on :${PORT}${devConsoleEnabled() ? `, console http://localhost:${PORT}/console` : ""}, buyer ${account.address}, registry ${process.env.REGISTRY_FIXTURE === "1" ? "fixture" : process.env.REGISTRY_URL}`));
