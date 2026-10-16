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

Prerequisites: Node 22 LTS (>= 20), Docker, [gitleaks](https://github.com/gitleaks/gitleaks) on `PATH`, Python 3 (doc checks only).

```sh
npm install                     # also enables the gitleaks pre-commit hook
cp .env.example .env
npm run wallets                 # fresh testnet keys into .env; prints addresses only
docker compose up -d            # Postgres on localhost:5433
```

Fund the buyer address with Base Sepolia USDC from the [Circle faucet](https://faucet.circle.com). Add `GEMINI_API_KEY` to `.env` if you run the inference seller.

```sh
npm run balance                                 # ETH and USDC per wallet
SELLER_ID=data PORT=4021 npm run seller         # terminal 1
npm run ping                                    # terminal 2: pays 0.001 USDC, prints tx link
```

Other sellers: `SELLER_ID=scraping PORT=4022 npm run seller`, `SELLER_ID=inference PORT=4023 npm run seller`. Run every command from the repo root (`.env` is read from the current directory).

## Tests

| Command | Proves |
|---|---|
| `npm run test:unit` | Seller failure handling (no network needed) |
| `npm run test:replay` | One signature, sent 2x then 5x in parallel: one 200, one on-chain Transfer |
| `npm run test:failure` | Unfulfillable paid requests: error, zero Transfers, zero balance change |
| `npm run typecheck` | TypeScript types |
| `npm run scan` | No secrets in files, git history, logs or build output |

Buyer agent ([docs/BUYER.md](docs/BUYER.md)):

```sh
npm -w @agent/buyer run fixture                 # listings from running sellers' /schema
npm -w @agent/buyer run test:unit               # no network
npm -w @agent/buyer run test:live -- happy      # also: budget, price, junk, standard
REGISTRY_FIXTURE=1 npm -w @agent/buyer start    # API on :4030
```

Replay and failure tests use real Base Sepolia payments and need a running seller and a funded buyer. Point them at other routes with env vars, for example:

```sh
SELLER_URL=http://localhost:4022 TEST_PATH="/books?page=1" TEST_PAYTO_VAR=SELLER_SCRAPING_ADDRESS npm run test:replay
```

Knobs: `SELLER_URL`, `TEST_PATH`, `TEST_BODY` (JSON, makes it a POST), `TEST_PAYTO_VAR`, `TEST_FAILURE_CASES` (JSON list).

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
