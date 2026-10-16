# PRD

Source brief `docs/BRIEF.md` not yet in repo. Requirements below reflect what is built and agreed so far; reconcile once brief arrives.

## Purpose
Pay-per-call marketplace where AI agents buy services from seller agents using x402 v2 micropayments in USDC on Base Sepolia.

## Users
- Buyer agents: discover a seller, pay per call, receive result.
- Seller operators: expose services with a price and schema.
- Judges/observers: see payments and ledger (later dashboard).

## Functional requirements
1. Sellers expose free `/health` and `/schema` (services, prices, schemas, payTo).
2. Paid endpoints answer unpaid calls with 402 + PAYMENT-REQUIRED.
3. One payment authorisation unlocks at most one result (replay protection).
4. Buyer is never charged when the seller fails (bad input, timeout, upstream error, invalid output).
5. Sellers: data (FX rate, 0.002 USDC), scraping (book page, 0.005), inference (Hindi summaries, 0.01), ping (0.001).
6. Phase 2: registry API for seller discovery; `GET /ledger`.
7. Phase 4: adversarial seller.

## Non-goals
- Mainnet, real funds, user accounts.

## Success criteria
- Real Base Sepolia transfers match prices exactly; replay and failure tests pass.
