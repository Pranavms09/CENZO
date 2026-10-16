# Progress

Updated 2026-10-16.

## Objective
Phase 1 done. Waiting for go-ahead on Phase 2 (registry API, `GET /ledger`).

## Completed milestones
- **Phase 0**: monorepo scaffold, gitleaks pre-commit hook, `npm run scan`, wallet generation, balance check, `/ping` seller, buyer client that checks the 402 before paying. First real payment: tx `0xa37c03…26df` (0.001 USDC buyer to seller-data).
- **Phase 1**:
  - Postgres `payment_claims`: UNIQUE `sig_hash` (sha256 of PAYMENT-SIGNATURE) and UNIQUE `auth_key` (network:payer:EIP-3009 nonce). Guard runs before x402; 409 on conflict; 503 if DB down.
  - `serve()` runner: input schema 400, timeout 504, upstream 502, own-output schema 500. Only 2xx settles.
  - Sellers (`SELLER_ID`): data `GET /rate` 2000 units (Frankfurter/ECB); scraping `GET /books` 5000 units (books.toscrape.com, robots.txt checked); inference `POST /summarize` 10000 units (Gemini 2.5 Flash, Hindi). All: free `/health`, `/schema`; paid `/ping` 1000.
  - gitleaks default ruleset plus custom key rule; `scan-secrets.ts` exact-value scan.
- **Docs**: all required docs and root `README.md` written; within limits.

## Verified (real Base Sepolia)
- `test:replay` passes on /ping, /rate, /books, /summarize: one 200 per signature, one Transfer, exact deltas.
- `test:failure` passes: bad input, unsupported pair, same currency, page 999, 3 texts, LLM upstream error. Zero Transfers, zero delta.
- `test:unit` passes. `npm run scan` clean.

## Not built
Registry, ledger, buyer agent, reputation, adversarial seller, reconcile script, dashboard, deploy.

## Blockers
- `docs/BRIEF.md` missing: prices and schemas not checked against the brief.
- Public facilitator intermittently fails settle ("replacement transaction underpriced"): 402, no charge.

## Next
1. Add `docs/BRIEF.md`; reconcile PRD.
2. Phase 2: registry + ledger migrations, registry API with search, `GET /ledger`.
3. Phase 3: buyer agent with budget reservation and price check.
4. Phase 4: adversarial seller, 9 test runners, reconcile script.
