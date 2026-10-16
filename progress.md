# Progress

## Objective
Phase 1: replay protection, no-charge-on-failure, three real sellers. DONE (2026-10-16). Phase 0 done (tx `0xa37c03…26df`).

## Implemented
- `payment_claims` (Postgres): UNIQUE `sig_hash` (sha256 of PAYMENT-SIGNATURE) + UNIQUE `auth_key` (network:payer:EIP-3009 nonce). Guard runs before x402; 409 on conflict; 503 if DB down.
- `serve()` runner: input schema 400, timeout 504, upstream 502, own-output schema 500. Only 2xx settles.
- Sellers (`SELLER_ID`): data `GET /rate` 2000 units (Frankfurter/ECB); scraping `GET /books` 5000 units (books.toscrape.com, robots.txt checked); inference `POST /summarize` 10000 units (Gemini 2.5 Flash, Hindi). All: free `/health`, `/schema`; paid `/ping` 1000.

## Verified (real Base Sepolia)
- `test:replay` passes on /ping, /rate, /books, /summarize: one 200 per signature, one Transfer, deltas exact.
- `test:failure` passes: bad input, unsupported pair, same currency, page 999, 3 texts, LLM upstream error. Zero Transfers, zero delta.
- `test:unit` passes (serve() failure modes). `npm run scan` clean.

## Blockers
- `docs/BRIEF.md` still missing: prices/schemas not checked against brief.
- Public facilitator intermittently fails settle ("replacement transaction underpriced"): 402, no charge.

## Next
1. Phase 2 (on request): registry API, `GET /ledger`.

## Dashboard (branch `dashboard`)
- Done: Run a Task page `/task` (form, 1s polling, budget meter, steps+tx links, explanation, `stopped_budget` shows API `stop_reason`); mock buyer `apps/dashboard/src/api/mockBuyer.ts`; `public/_redirects`; `VITE_BUYER_API_URL` (default :4030).
- Verified: `npm run typecheck`, `npm run build -w apps/dashboard` pass. Not browser-tested; buyer HTTP API (`POST /tasks`, `GET /tasks/:id`) not in repo yet.
- Theme: all pages use CSS vars (`styles/index.css`); light/dark/system toggle in header (localStorage, try/catch). Not visually checked.
- Error banners: shared `ErrorBanner` on all pages; live registry calls throw (no silent mock fallback). Buyer client normalizes string unit amounts (real buyer on origin/main sends strings).
- Not tested live: no registry on this branch, no .env/Postgres/Docker locally. Overview/Claims use legacy `/claims`, `/ledger` shapes absent from API_CONTRACT.
- Open: Judge Mode, deploy (needs Render URLs).
