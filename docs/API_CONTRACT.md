# API Contract (registry, ledger, buyer)

Shared contract between the registry (Teammate B), buyer (A), dashboard (C) and tests (D). Amounts are **integer strings of USDC base units** (6 decimals; `"1000"` = 0.001 USDC). Network `eip155:84532`, asset `0x036CbD53842c5426634e7929541eC2318f3dCF7e`. JSON field names are snake_case. Change this file before changing either side.

## Listing (registry `services`)

| Field | Type | Notes |
|---|---|---|
| `id` | string | Stable service id; the ledger's `service_id` |
| `name` | string | Display name |
| `category` | `"data"` \| `"inference"` \| `"scraping"` | |
| `endpoint_url` | string | Full URL including path, `https://` (or `http://localhost` in dev) |
| `method` | `"GET"` \| `"POST"` | GET takes input as query params, POST as JSON body |
| `price_units` | string | Integer, 1..100000 |
| `asset` | string | USDC address above |
| `network` | string | `eip155:84532` |
| `pay_to` | string | Seller wallet; the 402 `payTo` must equal it |
| `input_schema`, `output_schema` | object | JSON Schema; buyer validates requests and responses with them |
| `description` | string | |
| `created_at` | string | ISO 8601 |
| `reputation` | object | `{ calls: integer, success_rate: number 0..1 or null, median_latency_ms: integer or null }` |

Reputation is computed by the registry from `ledger_entries` per `service_id`: `calls` = rows with status `paid`, `paid_output_rejected` or `failed_not_charged`, plus `refused` rows whose `reason` starts with `price check:` (the seller's fault; budget refusals are not); `success_rate` = `paid` / `calls` (null when `calls` = 0); `median_latency_ms` over `paid` rows.

## Ledger entry (`ledger_entries`, migration 2, written by the buyer)

| Field | Type | Notes |
|---|---|---|
| `id` | uuid | |
| `created_at` | timestamptz | |
| `buyer` | string | Buyer wallet address |
| `service_id`, `service_name` | string | From the listing |
| `listed_price` | string | Units at call time |
| `asked_price` | string \| null | Units in the seller's 402; null if no valid 402 |
| `amount_paid` | string | Units moved on chain; `"0"` unless charged |
| `tx_hash` | string \| null | Present when charged |
| `status` | `paid` \| `paid_output_rejected` \| `refused` \| `failed_not_charged` | |
| `latency_ms` | integer \| null | |
| `reason` | string \| null | Refusal or failure detail; never secrets |

Exactly one row per attempted call. Reconciliation: sum of `amount_paid` = sum of USDC `Transfer` events out of the buyer wallet. Table owned by migrations 2-3; registry migrations start at version 4.

## Registry API (Teammate B)

| Route | Response |
|---|---|
| `GET /services?category=&max_price_units=` | `200 { "services": [Listing] }`; both filters optional |
| `GET /services/:id` | `200 Listing` or `404 { "error": "not_found" }` |
| `GET /ledger?limit=100&service_id=` | `200 { "rows": [LedgerEntry] }`, newest first, `limit` ≤ 500 |
| `GET /health` | `200 { "ok": true }` |

CORS for the dashboard origin. Read-only for the public; listings are seeded from each seller's `GET /schema`.

## Buyer API (`apps/buyer`)

| Route | Body / response |
|---|---|
| `POST /tasks` | `{ task: string, budget_units: string, max_concurrency?: 1..10, spec?: TaskSpec }` → `202 { run_id }`; 400 bad input, 422 unparseable task, 429 rate or run limit |
| `GET /tasks/:run_id` | `{ run_id, status: running \| done \| stopped_budget \| failed, budget_units, reserved_units, spent_units, steps: [{ service_name, status, units, tx_hash, reason }], explanation, stop_reason, result }` |
| `GET /health` | `{ ok, buyer, network, active_runs }` |

`TaskSpec`: `{ pages: int[], rating?: 1..5, sort: "price_asc" \| "price_desc", limit: int, currency: { base, quote }, summarize: { language: "hi", per: "book" \| "all" } }`. Step `status` adds `settlement_unknown` and `estimate`. Details: [BUYER.md](BUYER.md).
