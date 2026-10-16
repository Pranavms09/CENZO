// Dashboard contract types — Phase 2 (service registry, ledger, ledger summary, buyer task API).
// Additive only: does not replace the existing seller/claims types in `./api`.

export type ServiceCategory = "data" | "inference" | "scraping";

export interface ServiceReputation {
  calls: number;
  success_rate: number | null;
  median_latency_ms: number | null;
}

export interface ServiceListing {
  id: string;
  name: string;
  category: ServiceCategory;
  endpoint_url: string;
  method: string;
  price_units: string; // integer units
  asset: string;
  network: string; // expected "eip155:84532"
  pay_to: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  description: string;
  created_at: string; // ISO 8601
  reputation: ServiceReputation;
}

export type ServiceSort = "price" | "reputation" | "latency";

export interface ServiceListQuery {
  category?: ServiceCategory;
  max_price?: string;
  sort?: ServiceSort;
}

export interface ServicesResponse {
  services: ServiceListing[];
}

export type LedgerEntryStatus = "paid" | "paid_output_rejected" | "refused" | "failed_not_charged";

export interface LedgerEntry {
  id: string;
  created_at: string; // ISO 8601
  buyer: string;
  service_id: string;
  service_name: string;
  listed_price: string; // integer units
  asked_price: string; // integer units
  amount_paid: string; // integer units
  tx_hash: string | null;
  explorer_url: string | null;
  status: LedgerEntryStatus;
  latency_ms: number;
  reason: string | null;
}

export interface LedgerQuery {
  limit?: number;
}

export interface LedgerResponse {
  entries: LedgerEntry[]; // newest first
}

export interface LedgerSummaryStatusBucket {
  count: number;
  units: string; // integer units
}

export interface LedgerSummary {
  total_calls: number;
  total_paid_units: string; // integer units
  by_status: Record<LedgerEntryStatus, LedgerSummaryStatusBucket>;
}

export interface TaskSubmitRequest {
  task: string;
  budget_units: number;
  max_concurrency: number; // 1..5
}

export interface TaskSubmitResponse {
  run_id: string;
}

export type TaskRunStatus = "running" | "done" | "stopped_budget" | "failed";

export interface TaskStep {
  service_name: string;
  status: string;
  units: number;
  tx_hash: string | null;
  reason?: string | null; // present on the real buyer for refused/failed steps
}

export interface TaskStatusResponse {
  run_id: string;
  status: TaskRunStatus;
  budget_units: number;
  reserved_units: number;
  spent_units: number;
  steps: TaskStep[];
  explanation: string | null;
  stop_reason: string | null;
}
