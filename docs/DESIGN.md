# Design

Software and component design. System view: [../architecture.md](../architecture.md).

## 1. Principles

- Serve the 9 judged tests; correctness beats polish.
- Smallest code that works; no framework the hackathon does not need.
- Money as integer base units (string or bigint). `formatUsdc()` for display only.
- Fail closed: if unsure whether a call is safe or valid, refuse and do not charge.
- One codebase per role, configured by env.

## 2. Service model

`Service` (`apps/seller/src/service.ts`):

| Field | Type | Purpose |
|---|---|---|
| `id` | string | Stable service id (`fx-rate`, `books-page`, `summarize-hi`, `ping`) |
| `method` | `GET`/`POST` | GET reads query string, POST reads JSON body |
| `path` | string | Route |
| `priceUnits` | string | Integer USDC units, 1..100000 |
| `description` | string | Shown in 402 and `/schema` |
| `inputSchema`, `outputSchema` | JSON Schema | Published in `/schema`; enforced by `serve()` |
| `timeoutMs` | number | Handler deadline; abort signal fires on expiry |
| `handler(input, signal)` | async fn | Returns output object or throws |

### Adding a service
1. Create `apps/seller/src/services/<name>.ts` exporting a `Service` (or a factory if it needs a secret).
2. Add it to `BY_SELLER` in `apps/seller/src/index.ts`.
3. Write strict schemas (`additionalProperties:false`, bounded strings and arrays).
4. Throw `ServiceError` for expected failures; let unexpected errors become 502.
5. Add failure cases to `test:failure` and run `test:replay` on the new route.

## 3. Error contract

`ServiceError(status, code, message)` for known failures. Response body: `{ "error": code, "detail": message, "charged": false }`.

| Code | Status | Source |
|---|---|---|
| `bad_input` | 400 | input schema |
| `robots_disallowed` | 403 | books |
| `page_not_found` | 404 | books |
| `payment_already_used` | 409 | replay guard |
| `same_currency`, `unsupported_pair` | 422 | rate |
| `output_schema_violation` | 500 | own-output check |
| `upstream_failed` | 502 | any unexpected handler error |
| `robots_unavailable`, `claim_store_unavailable` | 503 | books, replay guard |
| `timeout` | 504 | `serve()` |

## 4. Services

### ping (all sellers) — `GET /ping`, 1000 units
Optional `echo` (≤ 64 chars). Returns `{pong:true, seller, echo?, at}`.

### fx-rate (data) — `GET /rate?base=USD&quote=INR`, 2000 units
Frankfurter `/v1/latest` (ECB reference rates, free, no key). Output `{base, quote, rate>0, date, source}`.

### books-page (scraping) — `GET /books?page=N`, 5000 units
N in 1..999. Checks robots.txt (`parseDisallow`), fetches `catalogue/page-N.html`, parses with regex (`parsePage`) into ≤ 20 books `{title, url, price{currency:"GBP", amount}, rating 1..5, availability}` plus `nextPage`. Partial parses fail the output schema, so a site layout change is never charged.

### summarize-hi (inference) — `POST /summarize`, 10000 units
Body `{texts:[1..2 strings, 20..8000 chars]}`. Gemini structured JSON output. Prompt wraps texts in `<text index>` tags and states they are data. Output `{language:"hi", model, summaries[{index, summary}]}`; summary must contain Devanagari (`devanagariRatio` guards against English replies).

## 5. Middleware order

Free routes, `replayGuard`, `paymentMiddleware`, service routes. Changing this order breaks replay protection or exposes free routes to the paywall; treat as an invariant.

## 6. Shared module API (`@agent/shared`)

| Export | Purpose |
|---|---|
| `NETWORK`, `CHAIN_ID`, `USDC`, `USDC_DECIMALS`, `USDC_EIP712`, `FACILITATOR_URL`, `RPC_URL`, `EXPLORER_TX` | Fixed chain config |
| `assertTestnetEnv()` | Exit on non-testnet config |
| `requireEnv()`, `requireAddress()` | Env access with fatal errors |
| `formatUsdc(units)` | bigint to decimal string, no floats |
| `db()`, `migrate()`, `claimPayment()` | `@agent/shared/db` |
| `compile()`, `errorsText()`, `JsonSchema` | `@agent/shared/schema` |

## 7. Test harness design (`scripts/`)

- `lib.ts`: viem public client, buyer account, `x402HTTPClient`, `usdcBalance`, `transfersFrom` (Transfer logs), `waitForTransfers`, `check`/`done` PASS/FAIL reporting.
- `test-replay.ts`: signs one payment manually, sends it 2x sequentially then 5x in parallel; race variant fires a fresh signature 5x in parallel first. Asserts one 200, one Transfer, exact balance deltas.
- `test-failure.ts`: paid requests that must fail; asserts error status, no Transfer, zero delta.
- `test-service.ts`: unit tests of `serve()` without network.

## 8. Planned designs

- **Buyer** (Phase 3): modules for task parsing (LLM), planner (deterministic ranking by reputation then price), budget (DB reservation), payer (x402 fetch with pre-sign price check hook), validator (shared Ajv), ledger writer, explainer (LLM over ledger rows).
- **Adversarial seller** (Phase 4): `SELLER_ID=adversarial` with modes: overpriced 402, wrong payTo, junk output (passes nothing), always failing.
- **Reconcile** (Phase 4): bigint sum of Transfer logs vs paid ledger rows.
