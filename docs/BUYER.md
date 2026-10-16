# Buyer Agent (Phase 3)

Code: `apps/buyer/src`. Spends real testnet USDC, so correctness beats features.

## API (`server.ts`, default port 4030)

| Route | Notes |
|---|---|
| `POST /tasks {task, budget_units, max_concurrency?, spec?}` | `202 {run_id}`. `spec` skips the LLM. |
| `GET /tasks/:run_id` | `{run_id, status, budget_units, reserved_units, spent_units, steps[], explanation, stop_reason, result}` |
| `GET /health` | buyer address, active runs |

Status: `running`, `done`, `stopped_budget`, `failed`. Step status: ledger status, `settlement_unknown`, `estimate`.

Guards (no browser token): `budget_units` 1..`MAX_TASK_BUDGET_UNITS` (200000), `max_concurrency` 1..10, `MAX_CONCURRENT_RUNS` (3), `TASKS_PER_IP_PER_MIN` (5), CORS from `CORS_ORIGINS`.

## Modules

| File | Role |
|---|---|
| `budget.ts` | `Budget` (sync `reserve`, `release`, `commit`, `lateCharge`), `Semaphore` |
| `offer.ts` | Price check of a decoded 402 against the listing; `sameOffer` |
| `pay.ts` | One attempt: unpaid 402, check, reserve, sign, intent row, paid call, outcome |
| `chain.ts` | `authorizationState`, `AuthorizationUsed` lookup, Transfer check |
| `store.ts` | `ledger_entries`, `payment_intents` (Postgres); memory store for tests |
| `listing.ts` | Listing shape, validity, input adapter with aliases, `maxBatch`, ranking |
| `registry.ts` | `REGISTRY_URL` or `REGISTRY_FIXTURE=1` (`fixtures/services.json`) |
| `spec.ts` | `TaskSpec` schema; Gemini parse (task text treated as data) |
| `executor.ts` | Pipeline and failover |
| `explain.ts` | Template explanation from ledger facts (no LLM numbers) |
| `recover.ts` | On start, resolves `pending` intents against chain |

## Money rules

- Integer base units only. `reserved + spent <= budget` always (`lateCharge` is the only exception and is reported).
- Reserve the asked amount (≤ listed) after the price check, before signing. Refusal or confirmed not-charged: release. Paid: commit. Unknown: hold.
- Price check refuses: x402Version ≠ 2, scheme ≠ exact, network, asset (must be Base Sepolia USDC and listed asset), payTo ≠ listed, amount > listed or > 100000, `maxTimeoutSeconds` > 300, `resource.url` host ≠ listed host, no matching `accepts` entry, any redirect.
- The signed `accepted` offer must equal the checked one; authorisation `from/to/value` must match.
- Intent row written before the paid request.

## Outcomes after paying

| Response | Result |
|---|---|
| `PAYMENT-RESPONSE` success, 200, valid output | `paid`, data used |
| same, invalid output | `paid_output_rejected`, data dropped, seller struck, fail over |
| same, non-200 | `paid`, no output, struck |
| 4xx/5xx (not 402), no header | `authorizationState`: unused `failed_not_charged` (release, late re-check at `validBefore+10s`); used `paid` |
| timeout, network error, 402, 2xx without success header | `settlement_unknown`; reservation held; poll until used (`paid`) or expired + 10 s (`failed_not_charged`) |

Schema-valid output the pipeline cannot use (no books with title and price, no positive rate, a missing summary) is also `paid_output_rejected` (same ledger row, reason `output unusable: ...`), struck, fail over.

`failed_not_charged` gets one retry with a new signature; then fail over. Late re-check that finds the authorisation used corrects the same ledger row to `paid`.

## Selection

Listing shape (registry contract): `id, name, category, endpoint_url, method, price_units, asset, network, pay_to, input_schema, output_schema, description, created_at, reputation{calls, success_rate (0..1 or null), median_latency_ms}`. Valid listings only, minus struck sellers (keyed by `pay_to`) and incompatible input schemas. Reliability `(success_rate × calls + 1) / (calls + 2)` (0.5 with no history); rank by `price / reliability`, then median latency, then price. Canonical inputs: scraping `{page}`, data `{base, quote}`, inference `{texts}`; aliases `pageNumber`, `from`, `to`, `text`. GET sends query strings, POST JSON.

## Pipeline

Estimate, scrape pages (parallel), filter and sort locally, one FX call, summaries batched to the listing's `maxItems`, combine. A budget refusal records a `refused` row, the run continues with what fits and ends `stopped_budget` with the shortfall.

## Tests

`npm -w @agent/buyer run test:unit` (no network), `test:store` (Postgres). Judged runners `npm run test:happy|budget|price|junk|standard` all run `apps/buyer/src/test/live.ts` against the real buyer with real USDC. Listings come from `REGISTRY_URL` (default `http://localhost:4020`, seeded by `npm run seed`) or `REGISTRY_FIXTURE=1` (snapshot via `npm -w @agent/buyer run fixture`). price and junk use the adversarial seller (`SELLER_ID=adversarial PORT=4024`); standard needs `STANDARD_URL` ([STANDARD-CLIENT.md](STANDARD-CLIENT.md)). A missing dependency records `not_run`, a crash records `fail`; results go to `docs/test-results/`. Reconciliation (one implementation, `packages/shared/src/reconcile.ts`) is used by `scripts/reconcile.ts`, `test:reconcile`, `/dev/reconcile` and the live runners. Tests that pay from the buyer wallet outside the agent (`test:replay`) write ledger rows too.

## Dev console

`GET /console` (static, `apps/buyer/console/`, strict CSP) plus read-only `GET /dev/wallet|ledger|summary|services|reconcile`. Enabled when `ENABLE_DEV_CONSOLE=1`; default on, off when `RENDER` is set. No keys in any response. `/dev/reconcile?since_block=` defaults to `RECONCILE_SINCE_BLOCK`, else the block before the first ledger row; max 20000 blocks (the public RPC caps `eth_getLogs` at 200 blocks per call). Start: `docker compose up -d && npm run dev:all`, open http://localhost:4030/console. Test: `npm run test:console`. Replaced later by the React dashboard.

## Reconcile breakdown (Phase 3 live runs, 2026-10-16)

Console reconcile from block 48194209: ledger 70000 = chain 70000 units, 16 transfers, nothing unmatched either way. Tx prefixes; full hashes in `ledger_entries`.

| Run | Units | Paid rows (tx) |
|---|---:|---|
| Happy path, 1st try (`failed`: page-2 scrape hit a facilitator settle failure, before the retry fix) | 17000 | books 0xbd63a0f4, rate 0xb2a3af81, summary 0x2e72301d |
| Happy path, 2nd try (`done`) | 22000 | books 0x74c8312d, books 0x55b29341, rate 0x96e3a321, summary 0xa67646fd |
| Budget 12000, concurrency 1 | 12000 | books 0x67d864ad, books 0xf632a5b1, rate 0x798a6150 |
| Budget 12000, concurrency 5 | 12000 | books 0x554f847c, books 0xca6a1e2e, rate 0x46e1ed98 |
| Junk output | 6000 | junk (`paid_output_rejected`) 0x4a6c7f73, books 0x7801a881 |
| Standard client (official example) | 1000 | weather 0xe2833672 |
| Price check, API checks (budget 1) | 0 | refused rows only |
| Retries after facilitator failures | 0 | 3 `failed_not_charged` rows, authorisations expired unused |
