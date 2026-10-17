# API Contract

Service listing:
{
  "id": "uuid",
  "name": "fx-rates",
  "category": "data" | "inference" | "scraping" | "product-search",
  "endpoint_url": "https://.../rate",
  "method": "GET" | "POST",
  "price_units": "2000",
  "asset": "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  "network": "eip155:84532",
  "pay_to": "0x...",
  "input_schema": { JSON Schema },
  "output_schema": { JSON Schema },
  "description": "...",
  "created_at": "ISO timestamp",
  "reputation": { "calls": 12, "success_rate": 0.92 | null, "median_latency_ms": 840 | null }
}

GET  /services?category=&max_price=&sort=price|reputation|latency  -> { "services": [listing...] }
GET  /services/:id                                                  -> listing
POST /services   (body = listing without id/created_at/reputation) -> 201 listing | 400 { "error", "details" }

Ledger entry:
{ "id", "created_at", "buyer", "service_id", "service_name",
  "listed_price", "asked_price", "amount_paid",
  "tx_hash": string | null, "explorer_url": string | null,
  "status": "paid" | "paid_output_rejected" | "refused" | "failed_not_charged",
  "latency_ms", "reason": string | null }

GET /ledger?limit=100   -> { "entries": [ledger entry...] }       (newest first)
GET /ledger/summary     -> { "total_calls", "total_paid_units",
                             "by_status": { "paid": {"count","units"}, ... } }

Buyer API (built by me, mock it until it exists):
POST /tasks { "task", "budget_units", "max_concurrency" } -> 202 { "run_id" }
GET  /tasks/:run_id -> { "run_id", "status": "running"|"done"|"stopped_budget"|"failed",
                         "budget_units", "reserved_units", "spent_units",
                         "steps": [{ "service_name", "status", "units", "tx_hash" }],
                         "explanation": string | null, "stop_reason": string | null }
