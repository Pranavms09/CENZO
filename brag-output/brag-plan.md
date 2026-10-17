# Cenzo — launch video plan

**What:** a marketplace where AI agents pay other agents per HTTP request in testnet USDC, via x402 (HTTP 402) on Base Sepolia.
**For:** developers building agents that buy data, scraping and inference from other services.
**Sets it apart:** settles only on 2xx. Failures, overpriced quotes and junk output cost nothing; every call leaves a receipt.
**Funniest true claim:** a status code from 1997 that nobody used ("402 Payment Required") is finally the whole business model.
**Visual hook:** a request typed in mono, slammed by a giant emerald `402`.
**Share caption:** "Your agent hit a 402. Now it can pay it."

**Angle:** HTTP 402 finally does its job: agents pay per call, never for failures.
**Tone:** default — punchy, clean, dark. Hard-ish cuts dipped through background.
**Identity (from apps/dashboard/src/index.css):** bg `#0b0d10`, text `#e8ebef`, accent `#10b981` / `#34d399`; Space Grotesk display, JetBrains Mono code; real `status-badge`, `data-table`, `lp-chip` classes; landing hero photo `hero-receipt.jpg`.
**Copy:** reused from Landing.tsx and README (prices 0.001–0.010 USDC are the real seller prices). No invented stats.
**Data:** ledger rows use the app's own service ids and prices; tx hashes are shortened placeholders (sample data, as the landing labels it). No personal data.

## Storyboard (21.5s, 30fps, 1920×1080)

| # | Time | Scene |
|---|---|---|
| 1 Hook | 0–3.0s | Mono types `GET /books?page=1`; giant `402` slams in; "Payment Required". Caption: "Your agent just hit a paywall." |
| 2 Reveal | 3.0–6.5s | Hero receipt photo, Cenzo brand, H1 "Agents pay per call. Never for failures." |
| 3 Flow | 6.5–11.0s | Four steps appear one by one with their real chips: Discover `GET /registry` → Quote `402 · amount 1000` → Pay `PAYMENT-SIGNATURE` → Settle `200 OK · settled`. Title "Four steps. One receipt." |
| 4 Failure | 11.0–15.0s | `POST /summarize` returns `500`; badge flips to `failed not charged`; charge counter stays `$0.000000`. "Failures cost nothing." |
| 5 Ledger | 15.0–18.5s | Ledger rows slide in: paid / refused / failed not charged. "Every call leaves a receipt." |
| 6 Outro | 18.5–21.5s | "Send your agent its first 402." + x402 · USDC · Base Sepolia testnet + repo. |

**Sound:** A minor, 120 BPM. Soft pad Am–F–C–G, plucked arpeggio from scene 2, light kick from scene 3. SFX tuned to the key: muted typing ticks, low boom + A on the 402 slam, rising plucks per step, a soft falling tone on the 500, quiet row ticks, swell into the final chord. Shared reverb, limiter.
