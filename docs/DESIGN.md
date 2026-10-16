# Design

## Service model
`Service` type (`apps/seller/src/service.ts`): `id, method, path, priceUnits, description, inputSchema, outputSchema, timeoutMs, handler(input, signal)`. GET reads query, POST reads JSON body. Add a service by writing one file in `apps/seller/src/services/` and listing it in `BY_SELLER` (`index.ts`).

## Error contract
Handlers throw `ServiceError(status, code, message)` for expected failures; anything else becomes 502 `upstream_failed`. Error body: `{error, detail, charged:false}`.

## Services
| Id | Route | Units | Notes |
|---|---|---|---|
| ping | GET /ping | 1000 | liveness, paid |
| rate | GET /rate | 2000 | Frankfurter/ECB FX |
| books | GET /books | 5000 | one catalogue page; robots cache 1h |
| summarize | POST /summarize | 10000 | Gemini 2.5 Flash, Hindi; Devanagari ratio check |

## Middleware order
free routes, `replayGuard`, x402 `paymentMiddleware`, service routes. Order is a security invariant; see [architecture.md](../architecture.md).

## Shared helpers
`requireEnv`, `requireAddress`, `formatUsdc` (bigint, no floats), `db()`, `migrate()`, `claimPayment()`, `compile()`.
