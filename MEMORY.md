# MEMORY

- Purpose: pay-per-call agent marketplace on x402 v2, Base Sepolia only (`eip155:84532`). Brief: `docs/BRIEF.md` (not yet added).
- State and next steps: [progress.md](progress.md). Architecture: [architecture.md](architecture.md). Specs: [docs/README.md](docs/README.md). Limits: `python3 scripts/check_docs.py`.
- Chain constants and money helpers: `packages/shared/src/index.ts`. Money is integer base units (6 decimals), never floats.
- SDK: `@x402/*` pinned 2.28.0. Express middleware verifies, buffers the handler response, and settles only if status < 400; if settle fails the body is dropped. Phase 1 "no charge on failure" relies on handlers returning 4xx/5xx.
- Price form: raw AssetAmount `{amount:"1000", asset: USDC, extra:{name:"USDC",version:"2"}}`. `extra` (EIP-712 domain) is mandatory with a raw AssetAmount; the SDK does not fill it.
- Replay: claim (sig hash + EIP-3009 nonce) inserted before x402 middleware; claim never released. Settle failures from the public facilitator return 402 and move no money; tests retry with a fresh signature.
- Sellers: one codebase, `apps/seller/src/services/*`; local ports data 4021, scraping 4022, inference 4023. Postgres on host port 5433 (5432 taken locally).
- Run scripts from repo root (`npm run seller|ping|balance`): `dotenv/config` reads `.env` from cwd.
- Secrets: keys only in `.env` (600, gitignored). `npm run scan` = `scripts/scan.sh` (committable files + full history). Pre-commit hook `.githooks/pre-commit`; gitleaks in `~/.local/bin`. Custom rule `evm-private-key` in `.gitleaks.toml` matches named keys only (bare 64-hex = tx hashes).
- Pitfalls: never enumerate `process.env` for `*_ADDRESS` (picks up `DBUS_SESSION_BUS_ADDRESS`). Do not `pkill -f` a pattern that appears in your own shell command.
