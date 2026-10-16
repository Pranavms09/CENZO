# Judge Viva Preparation Sheet: 20 Questions & Answers

High-impact, concise answers to the 20 most likely judge questions during the hackathon evaluation.

---

### Core Architecture & Protocol

#### 1. Why HTTP 402 instead of standard API keys or monthly subscriptions?
AI agents cannot open bank accounts, undergo KYC, or manage monthly billing cycles. HTTP 402 with x402 enables permissionless, machine-to-machine micropayments per request with zero account creation and instant on-chain settlement.

#### 2. How does x402 v2 work under the hood?
When a client requests a paid resource unpaid, the server responds with `HTTP 402 Payment Required` and a `PAYMENT-REQUIRED` header describing the price, asset, recipient address, and network. The client signs an EIP-3009 authorization and retries with `PAYMENT-SIGNATURE`. The server verifies and settles the payment via a facilitator.

#### 3. Why Base Sepolia rather than Ethereum Mainnet or other L2s?
Base Sepolia (`eip155:84532`) provides low transaction fees, sub-second block times, native USDC contract support (`0x036CbD53842c5426634e7929541eC2318f3dCF7e`), and safe testnet isolation without exposing real capital.

#### 4. Why integer strings instead of floating-point numbers for money?
Floating-point math introduces rounding errors and precision loss (e.g. `0.1 + 0.2 != 0.3`). All money is represented in 6-decimal integer base units (`1 USDC = 1,000,000 units`, `0.001 USDC = 1,000 units`), guaranteeing exact financial reconciliation to the last unit.

---

### Security & Replay Prevention

#### 5. How is replay prevented across concurrent and sequential requests?
Before passing requests to the payment middleware, the seller checks a Postgres `payment_claims` table with `UNIQUE` constraints on both `sig_hash` (sha256 of the payment header) and `auth_key` (`network:payer:nonce`). Once claimed, any subsequent attempt with that signature or nonce immediately receives `HTTP 409 Conflict` and is rejected without touching the chain.

#### 6. What stops an attacker from modifying header bytes while keeping the same nonce?
The `auth_key` constraint extracts the inner EIP-3009 cryptographic nonce and payer address. Even if the outer base64 header is re-encoded or modified, the underlying nonce conflict rejects the request with HTTP 409.

#### 7. How are private keys and sensitive credentials protected?
Private keys exist solely inside a gitignored `.env` file (mode 600). The repository enforces pre-commit hooks running Gitleaks and a custom secret scanner. Keys are never logged, printed in responses, or bundled into frontend artifacts.

---

### Adversarial Defenses & Fault Tolerance

#### 8. How does the buyer agent defend against an overpriced seller?
Before signing any payment, the buyer validates the 402 challenge against the seller's verified registry listing. If the asked amount exceeds the listed price, the buyer immediately aborts, signs nothing, moves zero money, and logs status `refused`.

#### 9. What happens if a seller returns wrong recipient address (`payTo`) or wrong token?
The buyer validates that `payTo == listed_payTo`, `asset == USDC`, and `network == eip155:84532`. Any mismatch causes instant refusal without signing any authorization.

#### 10. What happens if a seller takes payment and returns junk data?
The buyer validates all returned bodies against the seller's declared JSON Schema. If the payload violates schema, the buyer logs `paid_output_rejected`, discards the data, applies a reputation penalty, and automatically re-routes the task to an honest alternative seller.

#### 11. What happens if a seller handler crashes or times out?
The seller's `serve()` runner settles payments ONLY if the final HTTP status is `< 400`. If an upstream API fails, a timeout expires, or the seller's output fails schema, the server returns 4xx/5xx and **no settlement occurs**. The buyer is never charged.

#### 12. What happens if the public x402 facilitator fails a settlement?
If the facilitator fails submission (e.g. "replacement transaction underpriced"), the seller returns 402 with no money moved. The buyer client detects the uncharged failure and retries with a fresh signature.

---

### Budget & Concurrency

#### 13. How is budget strictly enforced when running parallel requests?
The buyer uses an atomic asynchronous reservation lock. Before dispatching any request, the listed price is reserved from remaining budget. If available budget < price, the call is blocked immediately with an explicit stop reason.

#### 14. What happens when a reserved call gets refused or fails?
If an attempt is refused or returns an error, the reserved funds are immediately released back to the buyer's available pool for subsequent tasks.

---

### Reconciliation & Verification

#### 15. How does the financial reconciliation script work?
`scripts/reconcile.ts` queries the blockchain for all USDC `Transfer(from: buyer)` events and joins them with database `ledger_entries` where `status = 'paid'`. It verifies that every on-chain tx corresponds to exactly one ledger row and that the sum of transfers equals the sum of ledger amounts to the exact unit.

#### 16. How does the reputation system work?
Reputation is calculated deterministically from historic ledger records: success rate (`successful_paid / total_attempted`), median response latency, and price competitiveness. Sellers with schema failures or high latencies are deprioritized by the buyer's planner.

---

### Business Model & Future Roadmap

#### 17. How could this marketplace make money in production?
1. **Facilitator fee**: Take a 0.5% fee on settled volume.
2. **Registry staking**: Sellers stake USDC to earn verified placement and insurance bonding against junk output.
3. **Escrow & arbitration**: Offer multisig escrow for long-running batch jobs.

#### 18. How does this compare to traditional API marketplaces like RapidAPI?
RapidAPI requires human accounts, credit cards, vendor lock-in, and monthly recurring plans. Kurukshetra is fully autonomous: agents discover, pay, verify, and switch providers dynamically in milliseconds.

#### 19. What would you build next with more time?
1. Dynamic price negotiation over 402 headers.
2. Decentralized peer-to-peer reputation scoring using ERC-4337 or EAS (Ethereum Attestation Service).
3. Streaming micropayments for real-time token generation via state channels.

#### 20. What is the single biggest architectural win in your implementation?
Complete alignment with the 9 judged tests: every safety defense (replay guard, budget lock, price mismatch refusal, schema validation, and reconciliation) is cryptographically or database-enforced, with automated verification generating JSON evidence for the judges.
