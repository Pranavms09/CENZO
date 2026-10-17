# Progress

Updated 2026-10-17.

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

## Phase 3.5 (branch `a/buyer`)
- Done: reconcile breakdown, contract alignment, unusable-output rejection, dev console, `apps/facilitator` (offline tests pass).
- Pending: facilitator live tests (load, replay, failure, happy, budget, junk). Gas wallet `0xE349DACE04863f62ADaE4e0d70C0993DF2844793` has 0 ETH.

## Review of PRs #1 and #2 (on `a/buyer`)
- Fixed: registry seed advertised a hand-written inference schema; reconcile compared all-time ledger with last 100 blocks; replay payments missing from the ledger; render buyer ran `npm run ping`; hygiene flagged public tx hashes.
- Deduplicated: reconcile (3 copies into `packages/shared/src/reconcile.ts`), budget and price-check logic, schema-to-listing mapping (fixture now snapshots the registry).

## Steps 11-15 (branch `feat/universal-tasks`)
- Step 11: `apps/buyer/src/compare.ts` behind `/tasks/plan`; `PlanCompare.tsx`.
- Step 13: `apps/buyer/src/sources.ts` is the one supported-sources list (`GET /sources`). Free text naming another site: 422 `unsupported_source` before the parser; parser `ignored_parts`: 422 `unsupported_request`. Nothing bought.
- Step 14: `catalog-search-a` (DummyJSON, 4000, :4029) and `-b` (Fake Store, 2500, :4031), category `product-search` (migration 5). Free text maps to `product_search` and runs through `runGeneric`.
- Step 15: Workflow books form (`BooksForm.tsx`): pages 1-4, rating, per-call estimate; 4-page run done (42000 = estimate), reconcile 0.
- Verified: Flipkart texts 422 with ledger + wallet unchanged; books text `done`; "find phone page 1" settled (b `failed_not_charged` x2, a paid), reconcile diff 0.

## Deploy prep (branch `deploy/render-pages`)
- Done: `render.yaml`, `docs/DEPLOY.md`, `npm run predeploy` (all PASS), `_redirects`. Not deployed.
- Next: user creates Blueprint and types secrets.

## Blockers
- Facilitator gas wallet unfunded.
- `docs/BRIEF.md` missing.
- Public facilitator intermittently fails settle; buyer waits ~70 s, then retries.

## Next
1. Fund the gas wallet; run the facilitator live suite.
2. Commit Step 11; regenerate the fixture (`gen-fixture.ts`) after registry changes.
3. Phase 4 is owned by Teammates B and D.
