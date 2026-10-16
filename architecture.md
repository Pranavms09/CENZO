# Architecture

npm workspaces monorepo. TypeScript, Node >= 20, run via `tsx`.

## Components

| Component | Path | Responsibility |
|---|---|---|
| Seller | `apps/seller` | Express server; one codebase, role chosen by `SELLER_ID` (data, scraping, inference, adversarial). Sells services behind x402. |
| Buyer | `apps/buyer` | Phase 0 client: decodes 402, checks offer, pays once (`npm run ping`). |
| Registry | `apps/registry` | Empty. Phase 2. |
| Dashboard | `apps/dashboard` | Empty. Later phase. |
| Shared | `packages/shared` | Chain constants, env guards, USDC formatting (`index.ts`), Postgres pool + migrations + payment claims (`db.ts`), JSON Schema compile (`schema.ts`). |
| Scripts | `scripts/` | Wallet gen, balance, replay/failure/unit tests, secret scan, doc limit check. |

## External boundaries

- Base Sepolia RPC `https://sepolia.base.org`; USDC `0x036C…CF7e`.
- x402 facilitator `https://x402.org/facilitator` (verify + settle; submits tx).
- Upstreams: Frankfurter (FX), books.toscrape.com (scrape, robots.txt honoured), Gemini 2.5 Flash (inference).
- Postgres 16 (docker-compose, host port 5433; Render in deploy, TLS).

## Paid request flow (seller)

```
request
  -> /health, /schema        free, no guard
  -> replayGuard             PAYMENT-SIGNATURE present? claim sig_hash + auth_key in Postgres
                             conflict 409 | DB down 503 (fail closed)
  -> x402 paymentMiddleware  no signature 402; verify via facilitator
  -> serve(service)          input schema 400 | timeout 504 | upstream 502 | output schema 500 | 200
  -> middleware settles only if status < 400; settle failure drops body, returns 402
```

Source: `apps/seller/src/index.ts`, `replay.ts`, `service.ts`.

## Auth boundaries

- No user accounts. Authorization = valid EIP-3009 payment signature for exact price, payTo, network.
- Seller holds only its public address. Buyer holds its private key in `.env`.
- Claims are never released: each authorisation unlocks at most one handler run.

## Services

Defined in `apps/seller/src/services/*` as `Service` objects (method, path, price, input/output schema, timeout, handler). Prices capped at 100000 units at startup.
