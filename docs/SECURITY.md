# Security

## Secrets
- Private keys and API keys only in `.env` (mode 600, gitignored). Seller needs only its public address.
- `npm run scan` (`scripts/scan.sh`): gitleaks over committable files and full history plus exact-value scan. Pre-commit hook `.githooks/pre-commit`.
- Custom gitleaks rule `evm-private-key` matches named keys only; bare 64-hex values are tx hashes and allowlisted.
- Never log keys or payment payloads; logs show payer address only.

## Network safety
- Base Sepolia only. `assertTestnetEnv()` hard-fails on any other network, chain, RPC or facilitator.
- Price cap 100000 units (0.10 USDC) enforced at startup.

## Payment integrity
- Replay: each authorisation claimed once (sig hash + EIP-3009 nonce) before verification; claim never released.
- Fail closed: claim store down returns 503, no service, no charge.
- No charge on failure: only 2xx settles; output validated against own schema before 200.
- Buyer checks 402 offer (network, scheme, amount, payTo) before signing.

## Input and upstream
- JSON Schema validation on every input; body limit 64 KB.
- Handlers time out and abort upstream calls.
- Scraper honours robots.txt; fails closed if robots.txt unavailable.
- Scraped URLs constrained to `https://books.toscrape.com/catalogue/`.

## Pitfalls
- Do not enumerate `process.env` for `*_ADDRESS` (matches `DBUS_SESSION_BUS_ADDRESS`).
- DB TLS: non-local URLs use `rejectUnauthorized:false` (Render). Revisit for production.
