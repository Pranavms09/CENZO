# Cenzo: Pay-per-call Agent Economy

[![Cenzo launch video](brag-output/brag.jpg)](brag-output/brag.mp4)

A marketplace where AI agents pay other agents **per HTTP request** in testnet USDC, using [x402 v2](https://docs.x402.org) (HTTP `402 Payment Required`) on **Base Sepolia**. A payment settles only when the seller returns a 2xx. Failures, overpriced quotes and junk output cost nothing, and every call leaves a receipt.

Built for the Kurukshetra hackathon.

> **Testnet only.** Network `eip155:84532`. No mainnet keys, RPCs or transactions anywhere in this repo; `assertTestnetEnv()` stops any service started with other network config.

---

## Contents

1. [How it works](#how-it-works)
2. [Architecture](#architecture)
3. [Payment lifecycle](#payment-lifecycle)
4. [Services and prices](#services-and-prices)
5. [Tech stack](#tech-stack)
6. [Quick start](#quick-start)
7. [Running the stack](#running-the-stack)
8. [APIs](#apis)
9. [Tests](#tests)
10. [Deployment](#deployment)
11. [Repository layout](#repository-layout)
12. [Design choices and security](#design-choices-and-security)
13. [Documentation](#documentation)

---

## How it works

1. **Discover**: the buyer agent asks the registry for services by category and max price.
2. **Quote**: an unpaid call to a seller returns `402` with the exact price, asset, network and `payTo`.
3. **Check**: the buyer compares the quote with the listing. Overpriced, wrong `payTo` or wrong asset: it refuses and signs nothing.
4. **Pay**: the buyer signs an EIP-3009 USDC authorisation and retries with `PAYMENT-SIGNATURE`.
5. **Serve**: the seller claims the signature in Postgres (replay guard), verifies it, runs the handler and validates its own output.
6. **Settle**: only a 2xx response is settled on chain by the facilitator. Errors return 4xx/5xx and move no money.
7. **Audit**: the buyer validates the body against the listed schema and writes a ledger row (`paid`, `refused`, `failed_not_charged`, `paid_output_rejected`) with the tx hash.

Key guarantees:

- **Replay-proof**: one signature unlocks exactly one response, even when sent many times in parallel.
- **No service, no charge**: bad input, timeouts, upstream errors or invalid output never settle.
- **Budget-safe**: the buyer reserves the price atomically before paying, under a concurrency cap.
- **Reconcilable**: the sum of `paid` ledger rows equals the on-chain transfers to the last base unit.

---

## Architecture

```mermaid
flowchart TB
    subgraph Client["Client (Cloudflare Pages)"]
        UI["Dashboard<br/>React 18 + Vite<br/>Firebase Google login / demo mode"]
    end

    subgraph Backend["Backend services (Render)"]
        Buyer["Buyer agent API :4030<br/>task parse, ranking, budget,<br/>price check, output check, ledger"]
        Registry["Registry API :4020<br/>service listings, search,<br/>ledger, reputation"]
        subgraph Sellers["Sellers (one Express codebase, SELLER_ID / EXTRA_SELLER)"]
            S1["data :4021<br/>/rate"]
            S2["scraping :4022<br/>/books"]
            S3["inference :4023<br/>/summarize"]
            S4["extra sellers :4025-4031<br/>units, text-stats, stocks, catalog"]
            S5["adversarial<br/>/overpriced /junk /fail ..."]
        end
        Fac["Self-hosted facilitator :4040<br/>(optional)"]
    end

    DB[("Postgres<br/>payment_claims, registry,<br/>ledger_entries, payment_intents")]
    PubFac["x402.org facilitator"]
    Chain[("Base Sepolia<br/>USDC (EIP-3009)")]
    Up["Upstreams<br/>Frankfurter, books.toscrape.com,<br/>Gemini, DummyJSON, Fake Store"]

    UI -- "HTTPS + CORS" --> Buyer
    UI -- "HTTPS + CORS" --> Registry
    Buyer -- "GET /services" --> Registry
    Buyer -- "x402: 402, sign, retry" --> Sellers
    Buyer --> DB
    Registry --> DB
    Sellers -- "replay claims" --> DB
    Sellers -- "verify / settle" --> PubFac
    Sellers -. "FACILITATOR_URL" .-> Fac
    PubFac --> Chain
    Fac --> Chain
    Sellers --> Up
```

| Component | Path | Responsibility |
|---|---|---|
| Dashboard | `apps/dashboard` | Landing, login, run tasks, workflow forms, plan compare, registry, ledger, reputation, live tester. Read-only towards money; never holds keys. |
| Buyer agent | `apps/buyer` | Turns a task into paid calls: LLM parse (no spending decisions), seller ranking by reputation then price, atomic budget, 402 price check, output validation, failover, ledger, explanation. |
| Registry | `apps/registry` | Service listings with prices and JSON Schemas, search, ledger and reputation reads. |
| Seller | `apps/seller` | x402 paywall per route, replay guard, `serve()` wrapper that settles only on 2xx with schema-valid output. |
| Facilitator | `apps/facilitator` | Optional self-hosted `/verify` + `/settle` with its own gas wallet and policy checks. |
| Shared | `packages/shared` | Chain constants, env guards, Postgres pool and append-only migrations, claims, Ajv schemas, reconcile. |
| Scripts | `scripts/` | Wallets, balances, seeding, the 9 judged tests, reconcile, secret scan, docs limits, predeploy gate. |

More: [architecture.md](architecture.md), [docs/ARCHITECTURE-DIAGRAM.md](docs/ARCHITECTURE-DIAGRAM.md).

---

## Payment lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant B as Buyer agent
    participant R as Registry
    participant S as Seller
    participant D as Postgres
    participant F as Facilitator
    participant C as Base Sepolia

    B->>R: GET /services (category, max price)
    R-->>B: listing (price, schemas, payTo)
    B->>B: reserve budget atomically
    B->>S: unpaid request
    S-->>B: 402 PAYMENT-REQUIRED
    alt quote differs from listing
        B->>B: refuse, sign nothing, release budget
    else quote matches
        B->>S: retry with PAYMENT-SIGNATURE (EIP-3009)
        S->>D: INSERT claim (unique sig hash + nonce)
        alt already claimed
            S-->>B: 409, no work, no money
        else first claim
            S->>F: verify
            S->>S: handler + output schema check
            alt error or invalid output
                S-->>B: 4xx/5xx, not settled (failed_not_charged)
            else 2xx
                S->>F: settle
                F->>C: transferWithAuthorization
                S-->>B: 200 + PAYMENT-RESPONSE (tx hash)
                B->>B: validate body, else paid_output_rejected + re-buy
                B->>D: ledger row (status, tx hash, latency)
            end
        end
    end
```

---

## Services and prices

Prices are integer USDC base units (6 decimals): `1000` = 0.001 USDC.

| Seller | Port | Route | Price (USDC) | What |
|---|---|---|---|---|
| any | — | `GET /ping` | 0.001 | Paid connectivity check |
| `data` | 4021 | `GET /rate?base=USD&quote=INR` | 0.002 | Latest ECB reference FX rate (Frankfurter) |
| `scraping` | 4022 | `GET /books?page=1` | 0.005 | One books.toscrape.com catalogue page, robots.txt respected |
| `inference` | 4023 | `POST /summarize` `{"texts":["..."]}` | 0.010 | Hindi summary of 1–2 texts (Gemini) |
| `units-basic` | 4025 | `GET /convert` | 0.001 | Unit conversion |
| `units-pro` | 4026 | `GET /convert` | 0.0025 | Unit conversion, pro tier |
| `text-stats` | 4027 | `POST /stats` | 0.0015 | Text statistics |
| `stock-screen` | 4028 | `POST /screen` | 0.008 | Stock screen over cached daily series |
| `catalog-search-a` | 4029 | `POST /search` | 0.004 | Product search (DummyJSON) |
| `catalog-search-b` | 4031 | `POST /search` | 0.0025 | Product search (Fake Store) |
| `adversarial` | — | `/overpriced` `/wrong-payto` `/wrong-asset` `/junk` `/fail` | — | Misbehaving seller for the judged tests |

Every seller also serves free `GET /health` and `GET /schema` (prices plus input/output JSON Schemas). The buyer exposes the supported sources at `GET /sources`; free text naming any other site gets `422 unsupported_source` before anything is bought.

---

## Tech stack

| Layer | Choice |
|---|---|
| Language / runtime | TypeScript, Node ≥ 20, `tsx`, npm workspaces |
| Backend | Express 4, `@x402/express` / `@x402/core` / `@x402/evm` 2.28.0 (pinned) |
| Chain | viem, USDC EIP-3009 on Base Sepolia |
| Data | Postgres (`pg`), Ajv JSON Schema validation |
| LLM | Gemini (task parsing, Hindi summaries, explanations) |
| Frontend | React 18, Vite 6, lucide-react, Firebase Auth 11 |
| Hosting | Render (backend + Postgres), Cloudflare Pages (dashboard) |
| Security tooling | gitleaks pre-commit hook, `npm run scan` |

---

## Quick start

```sh
npm install                     # dependencies + gitleaks pre-commit hook
cp .env.example .env
npm run gen-wallets             # fresh testnet keys into .env; prints addresses only
docker compose up -d            # Postgres on localhost:5433
npm run balance                 # ETH and USDC per wallet
```

Fund the buyer address with Base Sepolia USDC from https://faucet.circle.com.

### Environment variables (names only)

Values live only in `.env` (gitignored) or host env vars. See [.env.example](.env.example).

- Wallets: `BUYER_PRIVATE_KEY`, `BUYER_ADDRESS`, `SELLER_{DATA,SCRAPING,INFERENCE,ADVERSARIAL}_PRIVATE_KEY` / `_ADDRESS`
- Sellers: `SELLER_ID`, `PORT`, `SELLER_URL`, `FACILITATOR_URL` (optional)
- LLM: `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_BACKUP_MODEL`
- Data: `DATABASE_URL`
- Buyer / registry: `REGISTRY_URL`, `CORS_ORIGINS`
- Dashboard (`apps/dashboard/.env`): `VITE_API_BASE_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`

---

## Running the stack

```sh
npm run dev:all        # registry + 3 sellers + extra sellers + buyer API (needs Postgres)
npm run seed           # register the core sellers
npm run seed:extra     # register the extra sellers
npm run dev            # dashboard on http://localhost:5173
```

- Dashboard: landing at `#/`, login at `#/login` (Google via Firebase, or **demo mode** without an account), app at `#/dashboard`.
- Dev console: `http://localhost:4030/console` (run a task, ledger, reconcile, services).
- Own facilitator: `npm run facilitator` (needs ETH in its gas wallet), then `FACILITATOR_URL=http://localhost:4040 npm run dev:sellers`.

---

## APIs

| Service | Endpoint | Purpose |
|---|---|---|
| Buyer | `POST /tasks` | Run a task with budget and concurrency |
| Buyer | `POST /tasks/plan` | Compare candidate plans before buying |
| Buyer | `POST /tasks/generic` | Free-text task through the generic runner |
| Buyer | `GET /tasks/:id` | Task status, results, explanation |
| Buyer | `GET /sources` | Supported sources and examples |
| Registry | `GET /services`, `GET /services/:id`, `POST /services` | Listings and search |
| Registry | `GET /ledger`, `GET /ledger/summary` | Ledger rows and totals |
| Facilitator | `POST /verify`, `POST /settle`, `GET /supported` | x402 facilitator |
| All | `GET /health` | Liveness |

Full contract: [docs/API_CONTRACT.md](docs/API_CONTRACT.md).

---

## Tests

```sh
npm run test:all       # all 9 judged tests
```

| Test | Command | What it proves |
|---|---|---|
| 1. Happy path | `npm run test:happy` | End-to-end task with ≥ 3 paid calls, verified on chain |
| 2. Reconciliation | `npm run test:reconcile` | Paid ledger rows equal on-chain transfers to the last base unit |
| 3. Budget | `npm run test:budget` | 0.012 USDC cap holds at concurrency 1 and 5 |
| 4. Price check | `npm run test:price` | Refuses `/overpriced`, `/wrong-payto`, `/wrong-asset`; 0 money moved |
| 5. Replay | `npm run test:replay` | 1 signature sent sequentially and 5× in parallel: one 200, one transfer |
| 6. Seller failure | `npm run test:failure` | Unfulfillable request returns ≥ 400 with 0 transfers |
| 7. Junk output | `npm run test:junk` | Schema-breaking 200 logged `paid_output_rejected`, reputation lowered, re-bought |
| 8. Standard client | `npm run test:standard` | x402 v2 compliance against the reference client and seller |
| 9. Key hygiene | `npm run test:hygiene` | Working tree, history and logs contain no keys |

Each test writes its outcome to `docs/test-results/<test>.json`. Unit tests: `npm run test:unit`, `npm -w @agent/buyer run test:unit`, `npm run test:facilitator`. Example tasks: [docs/EXAMPLE-TASKS.md](docs/EXAMPLE-TASKS.md).

---

## Deployment

- **Backend**: Render Blueprint [`render.yaml`](render.yaml): `agent-registry`, `seller-data`, `seller-scraping`, `seller-inference`, `buyer-agent`, `agent-facilitator`, plus Render Postgres `agent-db`. Secrets are typed in the Render dashboard (`sync: false`), never committed.
- **Dashboard**: Cloudflare Pages, build `npm ci && npm -w @agent/dashboard run build`, output `apps/dashboard/dist`; SPA routing via `apps/dashboard/public/_redirects`.
- **CORS**: set `CORS_ORIGINS` on the registry and buyer to the Pages origin.
- **Gate**: `npm run predeploy` before deploying.

Step by step: [docs/DEPLOY.md](docs/DEPLOY.md).

---

## Repository layout

```
apps/buyer         buyer agent + API, dev console, ping client
apps/dashboard     React dashboard (landing, login, task views, ledger)
apps/facilitator   self-hosted x402 facilitator
apps/registry      service registry + ledger API
apps/seller        Express sellers (core, extra, adversarial)
packages/shared    chain constants, env guards, Postgres, schemas, reconcile
scripts/           wallets, balances, seeding, tests, scans, predeploy
docs/              PRD, TRD, design, DB schema, security, UI/UX, deploy
brag-output/       launch video, poster, share copy
```

---

## Design choices and security

- Base Sepolia only (`eip155:84532`); startup fails on any other network config.
- Money is integer USDC base units (6 decimals), never floats.
- Payment claims are stored in Postgres with UNIQUE keys and checked before x402 verification; claims are never released.
- Only 2xx responses settle; seller failures must return 4xx/5xx.
- Migrations in `packages/shared/src/db.ts` are append-only.
- Private keys and API keys only in `.env` (gitignored) or host env vars. Never commit, log or expose them. Run `npm run scan` before committing.
- Upstream content and LLM output are untrusted: schemas bound every output; prompts mark texts as data.

Details: [docs/SECURITY.md](docs/SECURITY.md).

### Known issue

The public facilitator sometimes fails settlement ("replacement transaction underpriced"). The client gets 402 and is not charged; the buyer retries with a fresh signature.

---

## Documentation

- [architecture.md](architecture.md): components and flows
- [docs/README.md](docs/README.md): index of all specs
- [docs/BUYER.md](docs/BUYER.md), [docs/FACILITATOR.md](docs/FACILITATOR.md), [docs/DEPLOY.md](docs/DEPLOY.md)
- [progress.md](progress.md): current status
- Doc size limits: `python3 scripts/check_docs.py`
