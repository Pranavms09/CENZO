# Kurukshetra: Pay-per-call Agent Economy

A marketplace where AI agents pay other agents per request in testnet USDC, using [x402 v2](https://docs.x402.org) (HTTP 402 Payment Required) on **Base Sepolia**. Built for the Kurukshetra 24-hour hackathon.

> Testnet only. No mainnet keys, RPCs or transactions anywhere in this repo.

## What it does

- **Sellers** price each HTTP request. An unpaid call gets `402 Payment Required` with the price; the client signs a USDC authorisation and retries; the seller verifies, does the work, checks its own output and only then settles on chain.
- **Replay-proof**: one signed payment unlocks exactly one response, even when sent many times in parallel.
- **No service, no charge**: bad input, timeouts, upstream errors or invalid output return an error and move no money.
- **Planned**: a registry to discover services, a buyer agent that works within a budget and refuses bad offers, a ledger and reputation dashboard.

## Status

| Phase | Scope | Status |
|---|---|---|
| 0 | One real x402 payment end to end | Done |
| 1 | Postgres, replay protection, no-charge-on-failure, 3 sellers | Done |
| 2 | Registry API, `GET /ledger` | In progress (teammate) |
| 3 | Buyer agent (budget, price check, output validation, failover) | Done |
| 4 | Adversarial sellers, judged-test runners, reconciliation | Planned |
| 5 | React dashboard on Cloudflare Pages | Planned |
| 6 | Render deploy, CORS | Planned |

Details: [progress.md](progress.md).

## Services available now

| Seller (`SELLER_ID`) | Route | Price | What |
|---|---|---|---|
| any | `GET /ping` | 0.001 USDC | Paid connectivity check |
| `data` | `GET /rate?base=USD&quote=INR` | 0.002 USDC | Latest ECB reference FX rate (Frankfurter) |
| `scraping` | `GET /books?page=1` | 0.005 USDC | One books.toscrape.com catalogue page, robots.txt respected |
| `inference` | `POST /summarize` `{"texts":["..."]}` | 0.010 USDC | Hindi summary of 1 to 2 texts (Gemini) |

Every seller also serves free `GET /health` and `GET /schema` (prices plus input/output JSON Schemas).

## Quick start

The one command to start and run the test suite:
```sh
npm run test:all
```

Setup & local startup:
```sh
npm install                     # installs dependencies and gitleaks pre-commit hook
cp .env.example .env
npm run gen-wallets             # fresh testnet keys into .env; prints addresses only
docker compose up -d            # Postgres on localhost:5433
npm run balance                 # view ETH and USDC balances per wallet
```

Fund your buyer address with Base Sepolia USDC from https://faucet.circle.com (20 USDC every 2 hours).

### Environment Variables (Names Only)
These variables configure the system in `.env`. Values are strictly private and never committed:
- `BUYER_PRIVATE_KEY` / `BUYER_ADDRESS`
- `SELLER_DATA_PRIVATE_KEY` / `SELLER_DATA_ADDRESS`
- `SELLER_INFERENCE_PRIVATE_KEY` / `SELLER_INFERENCE_ADDRESS`
- `SELLER_SCRAPING_PRIVATE_KEY` / `SELLER_SCRAPING_ADDRESS`
- `SELLER_ADVERSARIAL_PRIVATE_KEY` / `SELLER_ADVERSARIAL_ADDRESS`
- `SELLER_ID` (`data`, `scraping`, `inference`, `adversarial`)
- `PORT` (e.g. 4021)
- `GEMINI_API_KEY` / `GEMINI_MODEL` / `GEMINI_BACKUP_MODEL`
- `SELLER_URL`
- `DATABASE_URL`

---

## Three Example Tasks

Each task exercises all three seller types (FX rates, catalogue scraping, and Hindi inference) and is fully parametrized:
1. **Indo-European Literary Import & Price Index**: EUR to INR conversion, 2 pages of books, executive Hindi summary (Budget: 0.025 USDC).
2. **Tokyo-Mumbai Tech Book Market Radar**: USD to JPY/INR parity, 3 pages of books, Asian market briefing in Hindi (Budget: 0.035 USDC).
3. **Heritage Antiquarian & Cultural Archive Indexer**: GBP to EUR valuation, 1 page of heritage titles, cultural précis in Hindi (Budget: 0.020 USDC).

Detailed parameters & judge options: [docs/EXAMPLE-TASKS.md](docs/EXAMPLE-TASKS.md).

---

## The 9 Judged Tests

Run all 9 tests in one command:
```sh
npm run test:all
```

Individual test runners:
| Test | Command | What It Proves |
|---|---|---|
| **1. Happy Path** | `npm run test:happy` | End-to-end task with >= 3 paid calls and on-chain verification |
| **2. Reconciliation** | `npm run test:reconcile` | Sum of paid ledger rows equals on-chain transfers to the last base unit |
| **3. Budget** | `npm run test:budget` | Strict 0.012 USDC budget cap enforced under concurrency 1 and 5 |
| **4. Price Check** | `npm run test:price` | Buyer refuses `/overpriced`, `/wrong-payto`, and `/wrong-asset` with 0 money moved |
| **5. Replay** | `npm run test:replay` | 1 signature sent sequentially & 5x in parallel -> exactly one 200 and one Transfer |
| **6. Seller Failure** | `npm run test:failure` | Unfulfillable request returns >= 400 with 0 transfers and 0 balance change |
| **7. Junk Output** | `npm run test:junk` | Catches schema-breaking 200 payload, logs `paid_output_rejected`, lowers reputation, re-buys |
| **8. Standard Client** | `npm run test:standard` | Bidirectional x402 v2 compliance with reference client and seller |
| **9. Key Hygiene** | `npm run test:hygiene` | Scans working tree, commit history, and logs with zero leaked keys |

Every test writes its structured outcome to `docs/test-results/<test>.json`.

### Buyer agent, dev console, own facilitator (branch `a/buyer`)

```sh
npm run dev:all                                  # 3 sellers + buyer API (:4030); needs Postgres
open http://localhost:4030/console               # dev console: run a task, ledger, reconcile, services
npm -w @agent/buyer run test:unit                # buyer engine, no network
npm run facilitator                              # self-hosted facilitator on :4040 (needs ETH in its gas wallet)
FACILITATOR_URL=http://localhost:4040 npm run dev:sellers
```

Details: [docs/BUYER.md](docs/BUYER.md), [docs/FACILITATOR.md](docs/FACILITATOR.md).

## Repository layout

```
apps/seller       Express seller, one codebase, role from SELLER_ID
apps/buyer        buyer agent + API (Phase 3), Phase 0 ping client
apps/registry     Phase 2 (empty)
apps/dashboard    Phase 5 (empty)
packages/shared   chain constants, env guards, Postgres, JSON Schema
scripts/          wallets, balances, tests, secret scans, doc checks
docs/             PRD, TRD, design, DB schema, security, UI/UX
```

## Key design choices

- Base Sepolia only (`eip155:84532`); startup fails on any other network config.
- Money as integer USDC base units (6 decimals), never floats.
- Payment claims stored in Postgres with UNIQUE keys, checked before x402 verification.
- x402 SDK `@x402/*` pinned to 2.28.0; it settles only when the handler returns status < 400.

## Security

Private keys and API keys only in `.env` (gitignored) or host env vars. Never commit, log or expose them. Run `npm run scan` before committing. See [docs/SECURITY.md](docs/SECURITY.md).

## Documentation

- [architecture.md](architecture.md): components and flows
- [docs/README.md](docs/README.md): index of all specs
- [progress.md](progress.md): current status
- Doc size limits: `python3 scripts/check_docs.py`

## Known issue

The public facilitator sometimes fails settlement ("replacement transaction underpriced"). The client gets 402 and is not charged; retry with a fresh signature.
