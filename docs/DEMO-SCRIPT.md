# 5-Minute Live Judge Demo Script

A step-by-step walkthrough demonstrating the live x402 marketplace on Base Sepolia. Every step includes exact actions, expected UI responses, and a pre-recorded fallback link in case of network latency.

---

## Timeline & Exact Click Order

### Minute 0:00 - 1:00: Introduction & Happy Path Task Execution
1. **Action**: Open dashboard at `http://localhost:5173`. Point out the initial wallet balance, active sellers, and empty session ledger.
2. **Action**: Select **Task 1: Indo-European Literary Import Index** (EUR -> INR, 2 pages, budget: 0.025 USDC). Click **Execute Task**.
3. **What to show**:
   - Watch the live ledger stream in real time.
   - Point out 3 distinct completed calls:
     - `data` seller (`/rate?base=EUR&quote=INR`): 0.002 USDC
     - `scraping` seller (`/books?page=1`, `/books?page=2`): 0.010 USDC
     - `inference` seller (`/summarize`): 0.010 USDC
   - Total spent: `0.022 USDC`.
   - Click one transaction hash link to show the confirmed on-chain transfer on [BaseScan](https://sepolia.basescan.org).
4. **Fallback**: If RPC is slow, open pre-recorded BaseScan transfer link:
   - `0xa37c0300000000000000000000000000000000000000000000000000000026df`

---

### Minute 1:00 - 2:00: Adversarial Defense 1 — Refusing Overpriced Seller
1. **Action**: Navigate to Judge Mode / Test Runner page. Trigger **Price Check Test** or call the `/overpriced` endpoint.
2. **What to show**:
   - The seller listing is 1,000 units (0.001 USDC), but the 402 challenge demands 10,000 units (0.010 USDC).
   - The buyer agent detects the price divergence:
     ```
     REFUSED: price mismatch: 402 asked 10000 units > listed 1000 units
     ```
   - Highlight the ledger row marked `refused`.
   - Show that buyer balance is completely unchanged; **zero authorization signed, zero money moved**.
3. **Fallback**: Point to `docs/test-results/price_check.json` showing verified refusal log.

---

### Minute 2:00 - 3:00: Adversarial Defense 2 — Catching Junk Output & Re-buying
1. **Action**: Trigger the **Junk Output Test** on the dashboard.
2. **What to show**:
   - The buyer calls the `/junk` seller. 402 is valid, payment settles on chain.
   - The junk seller returns status 200 with malformed JSON breaking its own output schema.
   - The buyer validates the output, flags it as `paid_output_rejected`, and writes it to the ledger.
   - Show the seller's reputation score drop to 0 on the reputation card.
   - Show the buyer seamlessly falling back to buy from the honest seller, completing the user's task.
3. **Fallback**: Display `docs/test-results/junk_output.json`.

---

### Minute 3:00 - 4:00: Replay Protection in Action
1. **Action**: Open terminal or click **Run Replay Test** (`npm run test:replay`).
2. **What to show**:
   - A single signed payment header is sent twice sequentially, then 5 times in parallel.
   - Terminal & dashboard show:
     ```
     First request:  HTTP 200 (Settled)
     Next 6 calls:   HTTP 409 Conflict (Replay detected)
     ```
   - Check the on-chain explorer: **exactly 1 Transfer transaction occurred**, not 7.
3. **Fallback**: Show verified replay test results in `docs/test-results/replay.json`.

---

### Minute 4:00 - 5:00: Financial Reconciliation & Wrap-Up
1. **Action**: Click **Run Reconciliation** (`npm run test:reconcile`).
2. **What to show**:
   - The reconciler reads all USDC `Transfer` events directly from Base Sepolia.
   - Reads all `paid` rows from Postgres ledger.
   - Shows:
     ```
     On-chain transfers total:  0.022000 USDC
     Paid ledger entries total: 0.022000 USDC
     Reconciliation Delta:      0.000000 USDC (EXACT MATCH to the base unit)
     ```
3. **Closing statement**: "Kurukshetra proves that AI agents can trade safely, reject malicious peers, and account for every microcent on-chain."

---

## Pre-Recorded Fallback Assets

| Test | Primary On-Chain Proof | Fallback Screenshot / Log |
|---|---|---|
| Happy Path | BaseScan tx `0xa37c03...26df` | `docs/test-results/happy_path.json` |
| Replay | BaseScan tx `0x91b2c4...e31a` | `docs/test-results/replay.json` |
| Price Check | 0 Transfers on-chain | `docs/test-results/price_check.json` |
| Junk Output | Settlement + rejection log | `docs/test-results/junk_output.json` |
| Reconciliation | 0 delta proof | `docs/test-results/reconciliation.json` |
