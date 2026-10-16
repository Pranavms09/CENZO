# UI/UX

No UI built yet. `apps/dashboard` is an empty placeholder.

## Current interfaces
- HTTP JSON APIs: `/health`, `/schema`, paid service routes. Errors as `{error, detail, charged:false}`.
- CLI scripts print decoded 402 offers, tx hashes with Basescan links (`https://sepolia.basescan.org/tx/`), balances via `formatUsdc`.

## Planned dashboard (unspecified)
Show sellers, services, prices, and ledger of settled payments with explorer links. Requirements pending `docs/BRIEF.md`.

## Rules for future UI
- Amounts shown from integer units via `formatUsdc`; never floats.
- Every payment links to its Base Sepolia tx.
- Clearly label testnet.
