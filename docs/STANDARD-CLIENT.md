# Standard-client test setup

Goal: our buyer pays an unmodified official x402 v2 seller.

1. In a scratch directory outside the repo, fetch `examples/typescript/servers/express/index.ts` from github.com/coinbase/x402 unchanged.
2. Its `package.json` uses `workspace:*`; instead install the published packages:
   `npm i @x402/core@2.28.0 @x402/evm@2.28.0 @x402/express@2.28.0 @x402/svm@2.28.0 dotenv express tsx`.
3. `.env`: `EVM_ADDRESS=<a testnet seller address>`, `SVM_ADDRESS=<any valid Solana pubkey>`, `FACILITATOR_URL=https://x402.org/facilitator`.
4. Free port 4021 (the example hard-codes it), then `npx tsx index.ts`.
5. From the repo root: `STANDARD_PAYTO_VAR=<env var holding EVM_ADDRESS> npm -w @agent/buyer run test:live -- standard`.

Expected: the 402 offers EVM and Solana entries; the buyer picks the Base Sepolia one, pays 1000 units, validates `{report:{weather,temperature}}`, ledger equals chain.
