# Deploy: Render (backend) + Cloudflare Pages (dashboard)

Base Sepolia only. No secret goes in any file: every `sync: false` value in `render.yaml` is entered in the Render dashboard.

## Order
1. Render: Blueprints -> New -> this repo (`render.yaml`). Enter the `sync: false` values. Leave `CORS_ORIGINS` and `REGISTRY_URL` empty for now if the URLs are not known yet.
2. Set the buyer's `REGISTRY_URL` to `https://<agent-registry>.onrender.com`.
3. Cloudflare Pages: root `/`, build `npm ci && npm -w @agent/dashboard run build`, output `apps/dashboard/dist`, env below.
4. Set `CORS_ORIGINS=https://<project>.pages.dev` on the registry and the buyer, then redeploy both.
5. Run `npm run predeploy` before deploying (scan, unit tests, env coverage, render.yaml has no secrets).
6. Seed the registry, then run the checks below.

## Render settings
Region: oregon, for every service and the DB. Plan: an always-on paid instance for the registry, sellers and buyer. Free instances sleep when idle, and a cold start can outlast the 60 s payment window. The DB plan is `basic-256mb`. Free Postgres may expire, so check Render's pricing page for current terms.

## Env per service (names only)
| Service | Secret (you type it in the dashboard) | Public / set in `render.yaml` |
|---|---|---|
| agent-registry | `CORS_ORIGINS` (not secret, entered later) | `DATABASE_URL` (from DB), `NODE_VERSION`; `PORT` and `RENDER` are set by Render |
| seller-data | `SELLER_DATA_ADDRESS` (address, not secret) | `SELLER_ID=data`, `DATABASE_URL`, `NODE_VERSION`; optional `FACILITATOR_URL` (dashboard) |
| seller-scraping | `SELLER_SCRAPING_ADDRESS` (address) | `SELLER_ID=scraping`, `DATABASE_URL`, `NODE_VERSION`; optional `FACILITATOR_URL` (dashboard) |
| seller-inference | **`GEMINI_API_KEY`**, `SELLER_INFERENCE_ADDRESS` (address) | `SELLER_ID=inference`, `DATABASE_URL`, `NODE_VERSION`; optional `FACILITATOR_URL` (dashboard) |
| buyer-agent | **`BUYER_PRIVATE_KEY`**, **`GEMINI_API_KEY`** (optional), `REGISTRY_URL`, `CORS_ORIGINS` | `DATABASE_URL`, `ENABLE_DEV_CONSOLE=0`, `NODE_VERSION`; optional caps `MAX_TASK_BUDGET_UNITS`, `MAX_CONCURRENT_RUNS`, `TASKS_PER_IP_PER_MIN` |
| agent-facilitator (optional) | **`FACILITATOR_PRIVATE_KEY`**, `FACILITATOR_PAYTO_ALLOWLIST` | `NODE_VERSION`; optional `FACILITATOR_RATE_PER_MIN` |
| Cloudflare Pages | none | `VITE_API_BASE_URL` (registry URL), `VITE_BUYER_API_URL` (buyer URL), `NODE_VERSION=22`. Optional: `VITE_BUYER_ADDRESS`, `VITE_FIREBASE_*` (public web config; add pages.dev to Firebase authorised domains). `VITE_USE_MOCKS` is accepted but not read |

Bold names are real secrets. Fields marked `sync: false` that hold only addresses or URLs are still left out of the file, because their values are not known until deploy.

## Facilitator
- Default: the sellers use `https://x402.org/facilitator`.
- To use ours, set `FACILITATOR_URL=https://<agent-facilitator>.onrender.com` on the 3 sellers. `FACILITATOR_PAYTO_ALLOWLIST` must contain every seller payTo: `SELLER_DATA_ADDRESS`, `SELLER_SCRAPING_ADDRESS` and `SELLER_INFERENCE_ADDRESS`. Add `SELLER_ADVERSARIAL_ADDRESS` only if the adversarial seller must settle. The gas wallet needs Base Sepolia ETH.
- Fallback in one step: delete `FACILITATOR_URL` on the sellers and redeploy. The shared default then applies (https://x402.org/facilitator).

Sellers hold only their own payTo address, never a private key. `GEMINI_API_KEY` is read only by the inference seller.

Each seller's public base URL is set locally when you seed and test. These variables are not set on Render:
- `SELLER_DATA_URL=https://<seller-data>.onrender.com`
- `SELLER_SCRAPING_URL=https://<seller-scraping>.onrender.com`
- `SELLER_INFERENCE_URL=https://<seller-inference>.onrender.com`

## Post-deploy checks
Run these from the repo root:
```sh
export REGISTRY_URL=https://<agent-registry>.onrender.com BUYER_URL=https://<buyer-agent>.onrender.com
export SELLER_DATA_URL=https://<seller-data>.onrender.com SELLER_SCRAPING_URL=https://<seller-scraping>.onrender.com SELLER_INFERENCE_URL=https://<seller-inference>.onrender.com

# Health: each returns 200 {"ok":true,...}
for u in $REGISTRY_URL $BUYER_URL $SELLER_DATA_URL $SELLER_SCRAPING_URL $SELLER_INFERENCE_URL; do curl -fsS "$u/health"; echo; done

# 402 without payment: expect "HTTP/2 402" and a payment-required header
curl -si "$SELLER_DATA_URL/rate?base=EUR&quote=INR" | grep -iE '^HTTP|^payment-required' | cut -c1-80
curl -si "$SELLER_SCRAPING_URL/books?page=1" | grep -iE '^HTTP|^payment-required' | cut -c1-80
curl -si -X POST -H 'content-type: application/json' -d '{"texts":["A short sample text for the 402 check."]}' "$SELLER_INFERENCE_URL/summarize" | grep -iE '^HTTP|^payment-required' | cut -c1-80

# Dev console must be off on Render: expect 404
curl -s -o /dev/null -w '%{http_code}\n' "$BUYER_URL/console"

# Seed the registry with the public seller URLs, then confirm listings point at onrender.com
npm run seed
curl -fsS "$REGISTRY_URL/services" | grep -o '"endpoint_url":"[^"]*"'
```
For replay and reconcile, set `DATABASE_URL` to the Render Postgres External URL in your shell only, never in a file. The replay test writes its payments to the ledger. If it uses the local DB, reconciliation of the public ledger breaks.
```sh
export DATABASE_URL='<Render external connection string>'   # paste in the shell
SELLER_URL=$SELLER_DATA_URL TEST_PAYTO_VAR=SELLER_DATA_ADDRESS npm run test:replay   # one 200, the other 6 are 409; exactly 2 Transfers (A + B)
npm run reconcile                                                                    # ledger total = chain total, diff 0
unset DATABASE_URL
```
`test:replay` and `reconcile` also read `BUYER_PRIVATE_KEY` / `BUYER_ADDRESS` and `SELLER_DATA_ADDRESS` from your local `.env`. These must be the same wallets that are deployed.
