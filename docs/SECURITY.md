# Security

Testnet-only system, but treated as if real money moved. Judged test 9 (key hygiene) and tests 4 to 7 (payment integrity) depend on this document.

## 1. Threat model

| Asset | Threat | Control |
|---|---|---|
| Buyer private key | Leak via repo, history, logs, frontend bundle, API response | `.env` only, scanners, no-log rule, no `VITE_*` secrets |
| Seller revenue | Replay of one authorisation for many results | Claim table with UNIQUE keys before verification |
| Buyer funds | Overpriced or redirected 402 (wrong payTo, token, network) | Buyer price check before signing (Phase 3) |
| Buyer funds | Charged for failure or junk | Seller settles only after valid output; buyer validates output |
| Buyer budget | Parallel calls overspend | Atomic reservation (Phase 3) |
| Mainnet funds | Misconfiguration | Hard network guard |
| Seller/LLM | Prompt injection in input texts | Texts marked as data; strict output schema |
| Third-party sites | Abusive scraping | robots.txt honoured, one page per paid call |

## 2. Secrets management

- Private keys (`*_PRIVATE_KEY`) and `GEMINI_API_KEY` live only in `.env` (mode 600, gitignored) locally and Render env vars in deploy.
- `npm run wallets` generates fresh testnet keys, writes them only to `.env`, prints addresses only.
- Sellers never load a private key; payTo is a public address.
- `.env.example` holds names only.
- Frontend: only `VITE_API_BASE_URL`. Anything prefixed `VITE_` is public by definition.
- Never print, log, commit or return a key. Logs show addresses, tx hashes, short signature-hash prefixes only. Payment payloads are not logged.

## 3. Secret scanning

- **Pre-commit**: `.githooks/pre-commit` runs `gitleaks git --pre-commit --staged`; refuses to commit if gitleaks is missing. Enabled by `npm install` (`prepare` sets `core.hooksPath`).
- **`npm run scan`** (`scripts/scan.sh`):
  1. Fails if `.env` is tracked or not ignored.
  2. gitleaks over committable files (tracked + untracked-not-ignored).
  3. gitleaks over full git history.
  4. `scripts/scan-secrets.ts`: reads every private key and API key value from `.env` and searches for those exact strings in tracked files, history, `logs/` and `dist/`. Prints only the variable name on a hit.
- `.gitleaks.toml`: default ruleset kept (`useDefault = true`) plus `evm-private-key` rule for 64-hex values assigned to key-like names. Bare 64-hex is not matched because tx hashes share the shape. Allowlists are line-scoped: tx hashes in `basescan.org/tx/` URLs and `"tx"`-style fields in ledger fixtures.
- Run the scan before every commit.

## 4. Network safety

- `assertTestnetEnv()` exits on any `NETWORK`, `X402_NETWORK`, `CHAIN_ID`, `RPC_URL`, `FACILITATOR_URL` that is not Base Sepolia / x402.org.
- Constants are hard-coded in `packages/shared/src/index.ts`; no mainnet value exists anywhere.
- Seller prices bounded to 1..100000 units (≤ 0.10 USDC) at startup.

## 5. Payment integrity

### Replay (test 5)
- Guard runs **before** x402 verify. Claims `sha256(PAYMENT-SIGNATURE)` and `network:payer:nonce`; both UNIQUE. Atomic `INSERT ... ON CONFLICT DO NOTHING` handles parallel duplicates.
- Lost claim: 409, handler and facilitator never reached.
- Claim is never released, even on handler or settle failure: retries need a new authorisation.
- DB unavailable: 503, fail closed. No service, no charge.
- On-chain EIP-3009 nonce gives a second, independent replay barrier.

### No service, no charge (test 6)
- x402 middleware settles only when final status < 400 (verified on SDK 2.28.0).
- `serve()` returns 4xx/5xx on bad input, timeout, upstream error, own-output schema violation. Error bodies include `charged:false`.

### Buyer-side (Phase 3, tests 3, 4, 7)
- Compare 402 offer with registry listing before signing; any mismatch refuses and signs nothing.
- Reserve budget atomically before each call.
- Validate output against the listed schema; junk recorded as `paid_output_rejected` and never used.
- Spending logic is deterministic code; the LLM never decides amounts or recipients.

## 6. Input and upstream handling

- Ajv strict validation of every input; `additionalProperties:false`; body limit 64 KB.
- Upstream calls use `AbortSignal` with per-service timeouts.
- Scraper: robots.txt fetched and cached 1 h; any error other than 404 refuses (fail closed). Output URLs pinned to `https://books.toscrape.com/catalogue/`.
- Inference: prompt states texts are data, not instructions; output must be Devanagari, length-bounded, schema-checked.
- Error responses never echo stack traces or upstream secrets.

## 7. Deployment security (Phase 6)

- Render env vars for keys; Blueprint must not inline secret values.
- CORS restricted to the Pages origin on registry and buyer APIs.
- Postgres TLS for non-local URLs. Currently `rejectUnauthorized:false` for Render; acceptable on testnet, revisit for anything real.
- Final full-history gitleaks scan before submission.

## 8. Known pitfalls

- Never enumerate `process.env` for `*_ADDRESS` patterns: picks up `DBUS_SESSION_BUS_ADDRESS`.
- Do not `pkill -f` a pattern that appears in your own shell command.
- Public facilitator settle failures return 402 with no charge; do not treat them as paid.
