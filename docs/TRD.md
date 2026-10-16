# TRD

Technical requirements. Product requirements: [PRD.md](PRD.md). Structure: [../architecture.md](../architecture.md).

## 1. Stack

| Area | Choice | Notes |
|---|---|---|
| Language | TypeScript, ES modules | `tsx` runs sources directly; `npm run typecheck` = `tsc --noEmit`. |
| Runtime | Node >= 20 | Node 22 LTS recommended. Dev box runs 25; switch to 22 if odd errors appear. |
| Repo | npm workspaces | `packages/*`, `apps/*`. |
| HTTP | Express 4 | JSON body limit 64 KB. |
| Payments | `@x402/core`, `@x402/express`, `@x402/fetch`, `@x402/evm` pinned **2.28.0** | Read docs.x402.org and github.com/coinbase/x402 before using new APIs; never guess. |
| Chain client | viem | Balances, Transfer logs, signing. |
| Validation | Ajv 8 (`strict`, `allErrors`) + ajv-formats | `packages/shared/src/schema.ts`. Shared by sellers (self-check) and buyer (output check). |
| DB | Postgres 16 via `pg` | Local docker on host port 5433; Render Postgres in deploy. |
| LLM | Google Gemini REST (`gemini-2.5-flash`, `GEMINI_MODEL`) | Inference seller now; buyer task parsing later. |
| Frontend (planned) | React + Vite | Cloudflare Pages. |

## 2. Chain and payment constants

Defined once in `packages/shared/src/index.ts`:

- Network `eip155:84532`, chain id 84532, RPC `https://sepolia.base.org`.
- USDC `0x036CbD53842c5426634e7929541eC2318f3dCF7e`, 6 decimals, EIP-712 domain `{name:"USDC", version:"2"}`.
- Facilitator `https://x402.org/facilitator`. Explorer `https://sepolia.basescan.org/tx/`.
- `assertTestnetEnv()` exits if `NETWORK`, `X402_NETWORK`, `CHAIN_ID`, `RPC_URL` or `FACILITATOR_URL` name anything else.

## 3. x402 behaviour (verified on 2.28.0)

- Price given as raw AssetAmount: `{amount:"1000", asset: USDC, extra:{name:"USDC",version:"2"}}`. `extra` is mandatory; the SDK does not fill it.
- Scheme `exact` (EIP-3009 `transferWithAuthorization`), `maxTimeoutSeconds: 60`.
- Express middleware verifies with the facilitator, runs the handler with the response buffered, and **settles only if status < 400**. If settle fails, the body is dropped and the client gets 402.
- Headers: `PAYMENT-REQUIRED` (402 offer), `PAYMENT-SIGNATURE` (client payment), `PAYMENT-RESPONSE` (settlement result with tx hash).

## 4. Seller runtime requirements

- One codebase, `apps/seller`; role from `SELLER_ID` ∈ {data, scraping, inference, adversarial}. Unknown id: exit.
- payTo from `SELLER_<ID>_ADDRESS`, validated as a 20-byte hex address. Seller needs no private key.
- Ports (local): data 4021, scraping 4022, inference 4023 (`PORT`).
- Every price is an integer string in 1..100000 units; checked at startup.
- Middleware order (security invariant): free routes, `replayGuard`, x402 `paymentMiddleware`, service handlers.
- `serve()` wrapper maps outcomes:

| Case | Status | Settles |
|---|---|---|
| Input fails schema | 400 `bad_input` | No |
| Handler `ServiceError` | its status (403/404/422/503) | No |
| Handler exceeds `timeoutMs` (abort signal fired) | 504 `timeout` | No |
| Other handler error | 502 `upstream_failed` | No |
| Output fails own schema | 500 `output_schema_violation` | No |
| Success | 200 | Yes |

- Replay guard: 409 `payment_already_used` on reuse; 503 `claim_store_unavailable` if DB down (fail closed).

## 5. Service upstreams

| Service | Upstream | Timeout | Guards |
|---|---|---|---|
| `fx-rate` | `api.frankfurter.dev/v1/latest` (free, no key) | 8 s | `^[A-Z]{3}$` codes, base ≠ quote, unsupported pair 422 |
| `books-page` | `books.toscrape.com/catalogue/page-N.html` | 10 s | page 1..999; robots.txt cached 1 h, fail closed; strict output schema catches layout changes |
| `summarize-hi` | Gemini `generateContent`, structured JSON | 25 s | 1 to 2 texts, 20..8000 chars; texts treated as data in prompt; Devanagari check on output |

## 6. Data

Append-only migrations in `packages/shared/src/db.ts`, run by `migrate()` at start under `pg_advisory_lock(402402)`. Details: [DB-SCHEMA.md](DB-SCHEMA.md). TLS on for non-localhost URLs.

## 7. Environment variables

| Var | Used by | Secret |
|---|---|---|
| `BUYER_PRIVATE_KEY`, `SELLER_*_PRIVATE_KEY` | buyer, tests (sellers do not need theirs) | Yes |
| `BUYER_ADDRESS`, `SELLER_{DATA,INFERENCE,SCRAPING,ADVERSARIAL}_ADDRESS` | all | No |
| `SELLER_ID`, `PORT` | seller | No |
| `GEMINI_API_KEY` | inference seller only | Yes |
| `GEMINI_MODEL` | inference | No |
| `DATABASE_URL` | seller, later registry/buyer | Yes (deploy) |
| `SELLER_URL` | buyer scripts, tests | No |
| `FACILITATOR_URL` | sellers (default x402.org) | No |
| `FACILITATOR_PRIVATE_KEY`, `FACILITATOR_PAYTO_ALLOWLIST` | apps/facilitator | key: Yes |
| `REGISTRY_URL` or `REGISTRY_FIXTURE=1` | buyer | No |
| `MAX_TASK_BUDGET_UNITS`, `MAX_CONCURRENT_RUNS`, `TASKS_PER_IP_PER_MIN`, `CORS_ORIGINS` | buyer API | No |
| `VITE_API_BASE_URL` (planned) | dashboard | No; nothing `VITE_*` may be secret |

`.env` is read from the current directory: run scripts from repo root. Template: `.env.example`.

## 8. Planned components (requirements)

- **Registry (Phase 2)**: HTTP JSON API; `GET /services?category=&maxPrice=`, `GET /services/:id`, `GET /ledger`; CORS for the Pages domain.
- **Buyer (Phase 3)**: built; see [BUYER.md](BUYER.md).
- **Reconcile (Phase 4)**: sum Transfer logs from buyer wallet since a start block; compare with sum of `amount_paid` in ledger rows with status `paid` or `paid_output_rejected`; exact bigint equality.
- **Deploy (Phase 6)**: `render.yaml` Blueprint (registry, 3 sellers, buyer API, Postgres); sellers share one build, differ by env only.

## 9. Testing

| Command | What it proves | Needs |
|---|---|---|
| `npm run test:unit` | `serve()` failure modes | nothing external |
| `npm run test:replay` | 1 signature: 2 sequential + 5 parallel sends give one 200, one Transfer; race variant too | running seller, funded buyer |
| `npm run test:failure` | unfulfillable paid calls: error, zero Transfers, zero delta | running seller, funded buyer |
| `npm -w @agent/buyer run test:unit` | budget, price check, 3c outcomes, failover | nothing external |
| `npm -w @agent/buyer run test:live -- <mode>` | happy, budget, price, junk, standard (real USDC) | sellers, Postgres, fixture |
| `npm run typecheck` | types | none |
| `npm run scan` | no secrets in tree, history, logs, build | gitleaks |

Test knobs: `SELLER_URL`, `TEST_PATH`, `TEST_BODY`, `TEST_PAYTO_VAR`, `TEST_FAILURE_CASES`.

## 10. Known issues

- Public facilitator intermittently fails settle ("replacement transaction underpriced"). Result: 402, no charge. Tests retry with a fresh signature. Buyer must treat it as `failed_not_charged`.
