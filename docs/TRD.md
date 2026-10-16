# TRD

## Stack
Node >= 20, TypeScript, Express, `tsx`. `@x402/*` pinned 2.28.0. viem. Postgres 16 via `pg`. Ajv-style JSON Schema (`packages/shared/src/schema.ts`).

## Chain
- Network `eip155:84532` only; `assertTestnetEnv()` exits on any other NETWORK, CHAIN_ID, RPC_URL, FACILITATOR_URL.
- Price as raw AssetAmount with `extra:{name:"USDC",version:"2"}` (mandatory EIP-712 domain).
- Amounts are integer base-unit strings; prices 1..100000 units, checked at startup.

## Seller runtime
- `SELLER_ID` picks services; payTo from `SELLER_<ID>_ADDRESS`. Ports: data 4021, scraping 4022, inference 4023.
- JSON body limit 64 KB.
- `serve()` maps failures: 400 input, 504 timeout, 502 upstream, 500 output-schema. Only 200 settles.
- Replay guard before x402; 409 on reuse, 503 if DB unavailable.

## Data
Ordered append-only migrations under advisory lock 402402. See [DB-SCHEMA.md](DB-SCHEMA.md).

## Env
`DATABASE_URL`, `SELLER_ID`, `PORT`, `SELLER_*_ADDRESS`, buyer key, `GEMINI_API_KEY` (inference only). `.env` from cwd (repo root).

## Testing
`npm run test:unit` (serve failure modes), `test:replay`, `test:failure` (real Base Sepolia), `typecheck`, `scan`.

## Known issues
Public facilitator intermittently fails settle ("replacement transaction underpriced"): 402, no charge; tests retry with fresh signature.
