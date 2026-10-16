# Documentation Checklist

Run before closing each phase.

## Always
- [ ] `python3 scripts/check_docs.py` passes (all files exist, within limits).
- [ ] `progress.md` shows current phase, verified test output, blockers, next steps.
- [ ] No secret values in any doc (`npm run scan`).
- [ ] No contradictions between PRD, TRD, DESIGN and code (prices, routes, statuses).

## Current state
- [x] All required files exist and are within limits.
- [x] Root `README.md` has quick start, tests, layout.
- [x] SECURITY covers keys, scanning, replay, settlement order.
- [x] DB-SCHEMA matches `packages/shared/src/db.ts` (migration 1).
- [x] architecture matches seller middleware order.
- [ ] `docs/BRIEF.md` added; PRD reconciled with it.

## Per phase
- [ ] P2: registry and ledger tables in DB-SCHEMA; registry API in TRD.
- [ ] P3: buyer modules in DESIGN; budget and price-check flow in architecture.
- [ ] P4: adversarial modes and 9 test commands in TRD and README.
- [ ] P5: UI-UX matches built dashboard.
- [ ] P6: deploy URLs, `render.yaml`, CORS in README and SECURITY.
