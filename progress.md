# Progress

Updated 2026-10-16.

## Objective
Phase 3 (buyer agent, `apps/buyer`) built and tested. Phase 2 (registry) is with Teammate B. Do not start Phase 4/5 without go-ahead.

## Completed milestones
- **Phase 0**: scaffold, gitleaks hook, `npm run scan`, wallets, first real payment.
- **Phase 1**: Postgres replay claims, `serve()` no-charge-on-failure, three sellers (data `/rate` 2000, scraping `/books` 5000, inference `/summarize` 10000 units).
- **Phase 3**: buyer API (`POST /tasks`, `GET /tasks/:id`, `/health`), sync budget reservation + semaphore, price check, signed-intent rows before paying, 3c outcome handling with chain checks (`authorizationState`, `AuthorizationUsed`), late re-check, crash recovery, failover with strikes, ranking by price/reliability, LLM task parse with `spec` override, batched summaries, template explanation. Migrations 2 (`ledger_entries`) and 3 (`payment_intents`). Details: [docs/BUYER.md](docs/BUYER.md).

## Verified
- Buyer unit tests: 39 checks pass (budget 100-way parallel, semaphore 1/3/5, 9 price-check refusals, junk, 3c used/unused/late-used/ambiguous, retry, failover). Store test passes on Postgres.
- Live Base Sepolia: happy path `done`, 4 paid txs, ledger 22000 = chain 22000; budget 12000 at concurrency 1 and 5: spent 12000, `stopped_budget`, shortfall 10000; price check (overpriced, other payTo): refused, balance unchanged; junk: `paid_output_rejected` then re-bought, ledger 6000 = chain 6000.
- API: caps, CORS allow-list, rate limit, LLM parse ignored injected payment instruction.
- Earlier: seller replay/failure tests, `npm run scan` clean.

## Phase 3.5 (branch `a/buyer`)
- Done: reconcile breakdown, branch, contract alignment (`endpoint_url`, `success_rate`), unusable-output rejection, dev console, `apps/facilitator` (offline tests pass), `docs/API_CONTRACT.md`.
- Pending: facilitator live tests (load 20+5, replay, failure, happy, budget, junk via `FACILITATOR_URL=http://localhost:4040`). Gas wallet `0xE349DACE04863f62ADaE4e0d70C0993DF2844793` has 0 ETH.

## Review of PRs #1 and #2 (on `a/buyer`)
- Judged runners were simulations recording fake passes (fake tx hashes, own BudgetManager, simulated settlement, tautological reconcile); now they run the real buyer and record real results (all 9 pass, 2026-10-16).
- Fixed: registry seed advertised a hand-written inference schema; reconcile compared all-time ledger with last 100 blocks; replay payments missing from the ledger; render buyer ran `npm run ping`; hygiene flagged public tx hashes.
- Deduplicated: reconcile (3 copies into `packages/shared/src/reconcile.ts`), budget and price-check logic, schema-to-listing mapping (fixture now snapshots the registry).

## Dashboard redesign (branch `feat/dashboard-redesign`)
- Stitch project `1599445023679210204` ("Cenzo Ledger" design system: near-black, emerald accent, Space Grotesk/Inter/JetBrains Mono). Screens: 5 dashboard pages + landing (v1 full page, v2 per-section).
- Built: sidebar shell (`Sidebar.tsx` replaces `Header.tsx`), per-page header, KPI strip on Ledger only, flat tokens in `index.css`. `tsc` + `vite build` pass; 5 tabs checked at 1440px and 390px (no horizontal overflow).
- Landing (`Landing.tsx`) at `#/`, dashboard at `#/dashboard/<tab>` (hash routes, no router dep). Built from Stitch full-page screen; verified routes + 390px.

## Blockers
- Facilitator gas wallet unfunded.
- No registry on any branch yet; buyer uses the fixture.
- `docs/BRIEF.md` missing.
- Public facilitator intermittently fails settle; buyer waits ~70 s, then retries.

## Next
1. Fund the gas wallet; run the facilitator live suite.
2. Hand `docs/API_CONTRACT.md` to Teammate B; switch buyer to `REGISTRY_URL` when the registry lands.
3. Phase 4 is owned by Teammates B and D.
