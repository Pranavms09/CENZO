# PRD: Cenzo, Pay-per-call Agent Economy

Kurukshetra hackathon (24h). Source of truth for scoring is the hackathon brief, `docs/BRIEF.md`, which is **not yet in the repo**. This PRD is derived from the approved project plan and the code built so far. Reconcile prices, schemas and test wording with the brief once it is added.

## 1. Problem

AI agents increasingly need to buy small units of work from other agents: a data lookup, a page scrape, an LLM call. Today that needs accounts, API keys and monthly billing. x402 v2 (HTTP 402 Payment Required) lets a server price each request and get paid on-chain per call, with no account. This project shows a working marketplace built on it, where every call, payment, refusal and failure is visible and reconcilable.

## 2. Product summary

A marketplace where AI agents pay other agents per request in testnet USDC on Base Sepolia:

- **Registry** lists services with price, schemas and seller wallet; searchable by category and price.
- **Sellers** (data, scraping, inference) answer unpaid calls with 402 and settle per request.
- **Buyer agent** takes a plain-language task and a budget, picks services, pays, validates outputs, combines them and explains what it bought, from whom, why and at what cost.
- **Ledger dashboard** shows every attempted call with its on-chain proof.
- **Reputation** (success rate, median latency, price) drives the buyer's seller choice.

## 3. Users

| User | Goal |
|---|---|
| Buyer agent (and its operator) | Get a task done within a budget, paying only for valid results. |
| Seller operator | Publish a service with a price and schema, get paid per call, never get replayed. |
| Judges | Run the 9 scored tests and verify ledger against chain. |
| Observer | Browse registry, ledger and reputation on the dashboard. |

## 4. Judged tests (design driver)

Every decision must serve these. Correctness beats polish.

1. **Happy path**: buyer completes a task end to end with real payments and tx hashes.
2. **Reconciliation**: sum of USDC Transfer events out of the buyer wallet equals sum of paid ledger rows, to the last unit.
3. **Budget**: buyer never exceeds its budget, including with parallel calls.
4. **Price check**: buyer refuses a 402 whose amount exceeds the listed price, or whose token, network or payTo differs from the listing. Nothing signed.
5. **Replay**: one payment authorisation unlocks exactly one response, sequential or parallel.
6. **Seller failure**: no service, no charge.
7. **Junk output**: buyer rejects output that breaks the listed schema, records it, lowers reputation, buys elsewhere if budget allows.
8. **Standard client**: a stock x402 client can pay our sellers.
9. **Key hygiene**: no secret in repo, history, logs, bundle or responses.

## 5. Functional requirements

### 5.1 Sellers (built, Phase 1)
- FR-S1: Free `GET /health` and `GET /schema` (services, prices, input/output schemas, payTo, network, asset).
- FR-S2: Paid routes return 402 with `PAYMENT-REQUIRED` when unpaid.
- FR-S3: Each signed authorisation is accepted once; reuse returns 409 and moves no money.
- FR-S4: Settle only after the handler succeeds and its output passes the seller's own schema. Bad input, timeout, upstream error or invalid output return 4xx/5xx and no charge.
- FR-S5: Price per service at most 0.10 USDC.

| Seller | Service | Route | Price |
|---|---|---|---|
| all | ping | `GET /ping` | 0.001 USDC |
| data | FX rate, one pair (Frankfurter, ECB reference rates) | `GET /rate?base=&quote=` | 0.002 USDC |
| scraping | one books.toscrape.com catalogue page, robots.txt respected | `GET /books?page=` | 0.005 USDC |
| inference | Hindi summary of 1 to 2 texts (Gemini) | `POST /summarize` | 0.010 USDC |

### 5.2 Registry (planned, Phase 2)
- FR-R1: Service listing: name, category (`data` / `inference` / `scraping`), endpoint, price (units), network, asset, payTo, input/output JSON Schema, description.
- FR-R2: Search by category and maximum price via HTTP API and a web page.
- FR-R3: `GET /ledger` raw JSON.

### 5.3 Buyer agent (planned, Phase 3)
- FR-B1: Input: plain-language task, budget in USDC, `max_concurrency` (at least 3 supported).
- FR-B2: LLM used only to parse the task and write the final explanation. Selection, budget and payment logic are deterministic code.
- FR-B3: Before signing, check 402 against the registry listing (amount ≤ listed, same asset, network, payTo). Mismatch: refuse, record, sign nothing.
- FR-B4: Reserve the listed price atomically before each call; release on refusal or failure.
- FR-B5: Validate every response against the listed output schema. Failure: status "paid, output rejected", output discarded, reputation lowered, retry with another seller if budget allows.
- FR-B6: Write a ledger row for every attempt.
- FR-B7: Final report: what was bought, from whom, why, cost, tx links.

### 5.4 Ledger and reputation (planned, Phases 2 to 5)
- FR-L1: Row per attempt: time, buyer, seller, service, listed price, amount paid, tx hash plus explorer link, status, latency.
- FR-L2: Statuses: `paid`, `paid_output_rejected`, `refused`, `failed_not_charged`.
- FR-L3: Reputation per seller: success rate, median latency, price.
- FR-L4: Reconcile script compares chain Transfers with paid ledger rows.

### 5.5 Adversarial sellers (planned, Phase 4)
Overpriced 402, wrong payTo, junk output, always failing. Used to prove tests 4, 6 and 7.

### 5.6 Dashboard (planned, Phase 5)
React + Vite on Cloudflare Pages: ledger, registry search, reputation, explorer links. See [UI-UX.md](UI-UX.md).

## 6. Non-functional requirements

- Base Sepolia only; hard-fail on any other network config.
- Integer money only (6-decimal base units). No floats anywhere in money paths.
- Deploy-friendly: `PORT` from env, `/health`, no local file state (Render disks are ephemeral).
- Backend on Render (Blueprint), frontend on Cloudflare Pages. No AWS.
- No secret in frontend; only `VITE_API_BASE_URL`.

## 7. Out of scope

Mainnet or real funds, user accounts and login, fiat on-ramp, seller self-registration UI, refunds (not needed: failed calls are never charged).

## 8. Milestones

| Phase | Scope | Status |
|---|---|---|
| 0 | One real payment end to end | Done |
| 1 | DB, replay, no-charge-on-failure, 3 sellers | Done |
| 2 | Registry API, `GET /ledger` | Next |
| 3 | Buyer agent | Planned |
| 4 | Adversarial sellers, 9 test runners, reconcile | Planned |
| 5 | Dashboard | Planned |
| 6 | Render + Pages deploy, CORS, README, full-history scan | Planned |

## 9. Success criteria

All 9 judged tests pass against the deployed system with real Base Sepolia transactions, and reconciliation matches to the last unit.

## 10. Open questions

- Exact brief wording and scoring for each test (needs `docs/BRIEF.md`).
- Whether prices in the brief differ from current ones.
- Final buyer LLM provider (Gemini key already available).
