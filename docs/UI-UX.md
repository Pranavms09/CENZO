# UI/UX

Status: **no UI built yet**. `apps/dashboard` is an empty placeholder (Phase 5). This document fixes the requirements so the dashboard serves the judged tests.

## 1. Current interfaces

### HTTP (sellers)
- `GET /health` → `{ok, seller, payTo, network}`.
- `GET /schema` → seller, network, asset, payTo, services with price and schemas.
- Paid routes: 402 + `PAYMENT-REQUIRED`; success 200 + `PAYMENT-RESPONSE`; errors `{error, detail, charged:false}`.

### CLI
- `npm run ping`: prints decoded 402 offer, offer checks, status, body, tx hash and Basescan link.
- `npm run balance`: ETH and USDC per wallet.
- Test scripts: `PASS`/`FAIL` lines, balance deltas like `+0.002000 USDC (2000 units)`, final `ALL CHECKS PASSED`.

## 2. Dashboard goals (Phase 5)

1. Let a judge verify every payment on chain in one click.
2. Make refusals and failures as visible as successes.
3. Show why the buyer chose a seller (reputation, price).

## 3. Pages

### 3.1 Ledger (default page)
Table, newest first, auto-refresh (poll `GET /ledger` every few seconds).

| Column | Format |
|---|---|
| Time | local time, ISO on hover |
| Buyer | short address `0x1234…abcd`, copy button |
| Seller / service | seller id + service id |
| Listed price | USDC, 6 decimals |
| Paid | USDC; `0` when not charged |
| Tx | short hash linking to `https://sepolia.basescan.org/tx/<hash>`; dash if none |
| Status | badge |
| Latency | ms |

Status badges (text plus colour, never colour alone):
- `paid`: green.
- `paid, output rejected`: amber.
- `refused`: grey, with reason (overpriced, wrong payTo, wrong network/token).
- `failed, not charged`: red outline.

Filters: status, seller, task. Footer totals: sum paid, call count, and reconciliation result if available.

### 3.2 Registry search
Filter by category (data / inference / scraping) and max price. Cards or rows: name, category, price, seller, endpoint, description; expandable input/output schema (pretty JSON).

### 3.3 Reputation
Per seller: success rate, median latency, median price, call count. Sort by any column. Adversarial sellers should visibly rank low.

### 3.4 Task view (if time allows)
Buyer task text, budget, spent, remaining, ledger rows of that task, final explanation.

## 4. Visual and interaction rules

- Persistent "Base Sepolia testnet" label in header.
- Amounts from integer units via `formatUsdc`; never floats or rounding.
- Monospace for addresses, hashes, amounts.
- Explorer links open in a new tab with `rel="noopener"`.
- Empty states: "No calls yet" with hint to run the buyer.
- Error state if API unreachable, with the API base URL shown.
- Responsive to phone width; table scrolls horizontally inside its container.
- Accessible: semantic table markup, keyboard focus, contrast AA, status text not colour-only.
- Light and dark themes via CSS variables.

## 5. Tech

React + Vite, built to static files for Cloudflare Pages. Only env var: `VITE_API_BASE_URL`. No secrets, no wallet connection, read-only.
