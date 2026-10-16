# Architecture

Pay-per-call agent marketplace on x402 v2, Base Sepolia. npm workspaces monorepo, TypeScript, Node >= 20, run via `tsx`. Requirements: [docs/PRD.md](docs/PRD.md), [docs/TRD.md](docs/TRD.md).

## 1. System overview

```
                 +-------------------------+        Cloudflare Pages (planned)
                 |  Dashboard (React/Vite) |  VITE_API_BASE_URL only
                 +-----------+-------------+
                             | HTTPS (CORS)
         +-------------------+---------------------+
         |                                         |
+--------v--------+   GET /services        +-------v--------+
| Registry API    |<-----------------------| Buyer agent    |   (built, P3)
| (planned)       |   GET /ledger          | task + budget  |
+--------+--------+                        +---+-------+----+
         |                                     |       | x402: 402 -> sign -> retry
         |        Postgres (claims,            |       |
         +------> registry, ledger) <----------+       |
                       ^                               v
                       | claims          +-------------+--------------+
                       +-----------------| Sellers (built)            |
                                         | data :4021 scraping :4022  |
                                         | inference :4023            |
                                         +-----+---------------+------+
                                               | verify/settle | upstream
                                               v               v
                                   x402.org facilitator   Frankfurter, books.toscrape.com,
                                   -> Base Sepolia USDC   Gemini
```

## 2. Components

| Component | Path | Status | Responsibility |
|---|---|---|---|
| Seller | `apps/seller` | Built | Express server. One codebase; `SELLER_ID` picks services and payTo. Replay guard, x402 paywall, schema-checked handlers. |
| Buyer (Phase 0 client) | `apps/buyer/src/ping.ts` | Built | Decode 402, check amount/asset/network/payTo, pay once, print tx link. |
| Buyer agent + API | `apps/buyer` | Built (P3) | Task parsing, selection, budget, price check, output check, ledger, explanation. See [docs/BUYER.md](docs/BUYER.md). |
| Registry | `apps/registry` | Empty (P2) | Service listings, search, `GET /ledger`. |
| Dashboard | `apps/dashboard` | Empty (P5) | Ledger, registry search, reputation. |
| Shared | `packages/shared` | Built | Constants and env guards (`index.ts`), Postgres pool, migrations, claims (`db.ts`), Ajv compile (`schema.ts`). |
| Scripts | `scripts/` | Built | Wallets, balances, test runners, secret scans, doc limit check. |

## 3. Seller internals

```
index.ts
  assertTestnetEnv()            exit on non-Base-Sepolia config
  SELLER_ID -> services[]       ping + BY_SELLER[id]
  price check 1..100000 units   exit on violation
  migrate()                     advisory-locked, append-only
  routes:
    GET /health, GET /schema    free
    replayGuard(sellerId)       replay.ts
    paymentMiddleware(...)      @x402/express, per "METHOD path"
    serve(service)              service.ts, one per service
```

- `replay.ts`: on `PAYMENT-SIGNATURE`, computes `sha256(header)` and `network:payer:nonce` from the decoded EIP-3009 authorisation, then `claimPayment()`. Lost insert: 409. DB error: 503. Unpaid requests pass through so x402 can answer 402.
- `service.ts`: `serve()` validates input, races handler against timeout (aborting upstream fetch), validates output, replies. Only 200 lets the middleware settle.
- `services/*.ts`: one `Service` object per file. See [docs/DESIGN.md](docs/DESIGN.md).

## 4. Paid request flow

```
Buyer                   Seller                       Facilitator        Chain
  | GET /rate              |                              |                |
  |----------------------->| replayGuard: no sig, pass    |                |
  |<-- 402 PAYMENT-REQUIRED| x402 middleware              |                |
  | check offer, sign      |                              |                |
  | GET /rate + SIGNATURE  |                              |                |
  |----------------------->| claim INSERT (unique)        |                |
  |                        |  lost -> 409, stop           |                |
  |                        | verify ---------------------->|                |
  |                        | serve(): input, handler,     |                |
  |                        |  output schema               |                |
  |                        |  error -> 4xx/5xx, no settle |                |
  |                        | 200 -> settle --------------->| transferWith-  |
  |                        |                              | Authorization ->|
  |<-- 200 + PAYMENT-RESPONSE (tx hash)                   |                |
```

Settle failure: body dropped, 402 returned, no money moved; claim stays consumed so a retry needs a new signature.

## 5. Buyer flow (Phase 3, built)

1. LLM parses task into required capabilities (no spending decisions).
2. Query registry; rank candidates by reputation, then price.
3. Reserve listed price from budget atomically; respect `max_concurrency`.
4. Unpaid call; compare 402 with listing (amount ≤ listed, asset, network, payTo). Mismatch: `refused`, release reservation.
5. Sign and send. Error: `failed_not_charged`, release. 200: validate against listed output schema; fail: `paid_output_rejected`, lower reputation, try next seller.
6. Write ledger row per attempt; LLM writes the final explanation from ledger data.

## 6. Trust and auth boundaries

- No user accounts. A request is authorised by a valid EIP-3009 authorisation for the exact price, asset, network and payTo; the facilitator verifies it.
- Sellers hold only public addresses. The buyer key lives in `.env` locally and Render env vars later; never in the frontend.
- Upstream content (scraped HTML, texts to summarise, LLM output) is untrusted: schemas bound every output; prompt marks texts as data.
- Postgres holds claims, `ledger_entries` and buyer-only `payment_intents`. Claims never released.
- Dashboard is read-only and public; it only calls registry/buyer read APIs.

## 7. Deployment (planned, Phase 6)

- Render Blueprint `render.yaml`: registry, seller-data, seller-inference, seller-scraping, buyer API (same build per seller, env differs), Render Postgres.
- Cloudflare Pages: Vite build, only `VITE_API_BASE_URL`. Registry and buyer allow CORS for the Pages origin.
- Stateless services: `PORT` from env, `/health`, no local files.

## 8. Critical dependencies

`@x402/*` 2.28.0 (settle-after-handler behaviour relied on), x402.org public facilitator (intermittent settle failures), Base Sepolia RPC, Frankfurter, books.toscrape.com, Gemini API, Postgres.
