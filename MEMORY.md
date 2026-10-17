# MEMORY

## Project
- Cenzo: pay-per-call agent marketplace on x402 v2, Base Sepolia only (`eip155:84532`). Kurukshetra 24h hackathon; 9 judged tests drive every decision (happy path, reconciliation, budget, price check, replay, seller failure, junk output, standard client, key hygiene).
- Brief: `docs/BRIEF.md` (not yet added). Phases 0 to 6 in [docs/PRD.md](docs/PRD.md); stop after each phase and report.
- State and next steps: [progress.md](progress.md). Architecture: [architecture.md](architecture.md). Specs: [docs/README.md](docs/README.md). Limits: `python3 scripts/check_docs.py`.

## Decisions
- Chain constants and money helpers: `packages/shared/src/index.ts`. Money is integer base units (6 decimals), never floats.
- SDK: `@x402/*` pinned 2.28.0. Express middleware verifies, buffers the handler response, and settles only if status < 400; if settle fails the body is dropped. "No charge on failure" relies on handlers returning 4xx/5xx.
- Price form: raw AssetAmount `{amount:"1000", asset: USDC, extra:{name:"USDC",version:"2"}}`. `extra` (EIP-712 domain) is mandatory; the SDK does not fill it.
- Replay: claim (sig hash + EIP-3009 nonce) inserted before x402 middleware; claim never released.
- Sellers: one codebase, `apps/seller/src/services/*`; local ports data 4021, scraping 4022, inference 4023. Postgres on host port 5433.
- Buyer (built, [docs/BUYER.md](docs/BUYER.md)): LLM only parses tasks; spending is deterministic. Budget reserve is synchronous. Intent row before paying; unclear outcomes resolved via USDC `authorizationState` and `AuthorizationUsed` (topic0 `0x98de5035...`).
- Deploy: `render.yaml` + Pages, [docs/DEPLOY.md](docs/DEPLOY.md); gate `npm run predeploy`. Frontend: `VITE_API_BASE_URL`, `VITE_BUYER_API_URL`. No AWS.

## Constraints and pitfalls
- Run scripts from repo root: `dotenv/config` reads `.env` from cwd.
- Secrets only in `.env` (600, gitignored). `npm run scan` before commits. Custom gitleaks rule `evm-private-key` matches named keys only (bare 64-hex = tx hashes).
- Public facilitator settle failures return 402 plus an unsuccessful PAYMENT-RESPONSE; buyer holds the reservation until `validBefore`+10s, then retries.
- `ledger_entries`/`payment_intents` created by buyer (migrations 2, 3, IF NOT EXISTS); registry owned by Teammate B.
- Never enumerate `process.env` for `*_ADDRESS` (picks up `DBUS_SESSION_BUS_ADDRESS`). Do not `pkill -f` a pattern in your own shell command.
- Node 25 on dev box; switch to Node 22 LTS on odd errors.
- Never scrape retail sites (Flipkart, Amazon), bypass bot protection, or use stealth/proxies. Product search uses keyless demo catalogs only, every result labelled "demo catalog, not live marketplace listings". Supported sources live only in `apps/buyer/src/sources.ts`.
