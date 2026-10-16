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

## Blockers
- `docs/BRIEF.md` and `docs/API_CONTRACT.md` missing: ledger columns and listing shape follow the Phase 3 brief; confirm with Teammate B (migration numbering may collide on merge).
- Public facilitator intermittently fails settle; buyer marks `settlement_unknown`, waits ~70 s, then retries.

## Next
1. Reconcile listing shape and migrations with Teammate B's registry; switch from fixture to `REGISTRY_URL`.
2. Phase 4: adversarial sellers, 9 test runners, reconcile script.
3. Phase 5: dashboard.
