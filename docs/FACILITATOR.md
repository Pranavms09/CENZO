# Self-hosted facilitator (`apps/facilitator`)

Why: the public x402.org facilitator failed about 2 of 15 settlements ("replacement transaction underpriced"). Ours settles one at a time with explicit nonces.

## What it is
- SDK classes: `x402Facilitator` (`@x402/core/facilitator`), `ExactEvmScheme` (`@x402/evm/exact/facilitator`), `toFacilitatorEvmSigner` (`@x402/evm`), same pattern as the official `examples/typescript/facilitator/basic`. EVM exact (EIP-3009) on `eip155:84532` only; ERC-6492 factories disabled.
- Endpoints: `GET /supported`, `POST /verify`, `POST /settle` (`{paymentPayload, paymentRequirements}`), `GET /health`. `PORT` from env (local 4040).
- Settlement: `SerialQueue` runs one settle at a time; nonce read once (`pending`), incremented per broadcast, re-read after any send error; each settle waits for its receipt (60 s timeout) before the next starts.
- Policy (`src/policy.ts`, checked before the SDK): network `eip155:84532`, scheme `exact`, asset Base Sepolia USDC, `payTo` in `FACILITATOR_PAYTO_ALLOWLIST`, amount 1..100000 units, authorisation `to`/`value` equal the requirements. Per-IP rate limit `FACILITATOR_RATE_PER_MIN` (300).
- Logs: tx hash, payer, payTo, amount, duration. Never the key or payload.

## Env
| Var | Notes |
|---|---|
| `FACILITATOR_PRIVATE_KEY` | Gas wallet. `npm run wallets` writes it to `.env` (600); covered by `npm run scan` exact-value check. Render: secret env var. |
| `FACILITATOR_PAYTO_ALLOWLIST` | Comma-separated seller addresses (data, scraping, inference). |
| `PORT`, `FACILITATOR_RATE_PER_MIN` | Optional. |

Gas wallet `0xE349DACE04863f62ADaE4e0d70C0993DF2844793` needs Base Sepolia ETH. Measured cost: about 85,700 gas per settle, about 0.00000051 ETH at 0.006 gwei. 0.01 ETH covers thousands of settles even at 10x gas prices.

## Switching sellers
Sellers read `FACILITATOR_URL` (default `https://x402.org/facilitator`). No code change:
```sh
npm run facilitator                                   # :4040
FACILITATOR_URL=http://localhost:4040 npm run dev:sellers
```
`assertTestnetEnv()` accepts any https URL, or http on localhost. Unset it to go back to x402.org.

## Deploying on Render
Facilitator web service env vars:
| Var | Value |
|---|---|
| `FACILITATOR_PRIVATE_KEY` | gas wallet key (secret) |
| `FACILITATOR_PAYTO_ALLOWLIST` | seller-data, seller-scraping, seller-inference addresses; add `SELLER_ADVERSARIAL_ADDRESS` if its junk route must settle |
| `PORT` | set by Render |
| `FACILITATOR_RATE_PER_MIN` | optional, default 300 per IP (sellers share Render egress IPs: keep it generous) |

Sellers: set `FACILITATOR_URL=https://<facilitator>.onrender.com`. Fallback in one step: delete `FACILITATOR_URL` from the sellers (default `https://x402.org/facilitator`) and redeploy. The judges' own sellers use their own facilitator; this only affects ours.

## Tests
`npm run test:facilitator` (policy, queue; no network). Live: `npm -w @agent/facilitator run test:load -- 20 5` (20 sequential + 5 parallel, real USDC, needs ETH in the gas wallet).
