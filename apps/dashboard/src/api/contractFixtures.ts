// Mock fixtures for Phase 2 dashboard contracts (service registry, ledger, ledger summary, buyer tasks).
// Additive only: does not touch the existing seller/claims fixtures in `./mockData`.
import { NETWORK, USDC } from "@agent/shared";
import { getExplorerTxUrl } from "../utils/format";
import type {
  ServiceListing,
  LedgerEntry,
  LedgerEntryStatus,
  LedgerSummary,
  LedgerSummaryStatusBucket,
  TaskStatusResponse,
} from "../types/contracts";

export const MOCK_SERVICE_LISTINGS: ServiceListing[] = [
  {
    id: "svc-data-ping",
    name: "Data Sentinel — Ping",
    category: "data",
    endpoint_url: "http://localhost:4021/ping",
    method: "GET",
    price_units: "1000",
    asset: USDC,
    network: NETWORK,
    pay_to: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
    output_schema: {
      type: "object",
      required: ["ok", "seller", "time"],
      properties: { ok: { type: "boolean" }, seller: { type: "string" }, time: { type: "string" } },
    },
    description: "Paid health verification check with 1000 unit micropayment",
    created_at: "2026-09-01T08:00:00.000Z",
    reputation: { calls: 142, success_rate: 0.993, median_latency_ms: 180 },
  },
  {
    id: "svc-data-rate",
    name: "Data Sentinel — FX Rate",
    category: "data",
    endpoint_url: "http://localhost:4021/rate",
    method: "GET",
    price_units: "2000",
    asset: USDC,
    network: NETWORK,
    pay_to: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string", minLength: 3, maxLength: 3 },
        to: { type: "string", minLength: 3, maxLength: 3 },
      },
    },
    output_schema: {
      type: "object",
      required: ["from", "to", "rate", "date"],
      properties: {
        from: { type: "string" },
        to: { type: "string" },
        rate: { type: "number" },
        date: { type: "string" },
      },
    },
    description: "Fetch live exchange rate between two fiat pairs via Frankfurter (ECB)",
    created_at: "2026-09-01T08:00:00.000Z",
    reputation: { calls: 98, success_rate: 0.97, median_latency_ms: 240 },
  },
  {
    id: "svc-scraping-books",
    name: "Scrape Harvester — Books",
    category: "scraping",
    endpoint_url: "http://localhost:4022/books",
    method: "GET",
    price_units: "5000",
    asset: USDC,
    network: NETWORK,
    pay_to: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    input_schema: {
      type: "object",
      properties: { page: { type: "string", pattern: "^[1-9][0-9]*$" } },
    },
    output_schema: {
      type: "object",
      required: ["page", "items", "count"],
      properties: {
        page: { type: "number" },
        count: { type: "number" },
        items: { type: "array", items: { type: "object", required: ["title", "price", "rating", "inStock"] } },
      },
    },
    description: "Scrapes a designated catalogue page from books.toscrape.com",
    created_at: "2026-09-03T12:00:00.000Z",
    reputation: { calls: 51, success_rate: 0.88, median_latency_ms: 620 },
  },
  {
    id: "svc-inference-summarize",
    name: "Vedic Synthesizer — Summarize",
    category: "inference",
    endpoint_url: "http://localhost:4023/summarize",
    method: "POST",
    price_units: "10000",
    asset: USDC,
    network: NETWORK,
    pay_to: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    input_schema: {
      type: "object",
      required: ["text"],
      properties: { text: { type: "string", minLength: 20, maxLength: 5000 } },
    },
    output_schema: {
      type: "object",
      required: ["summary", "originalLength", "summaryLength", "devanagariRatio"],
      properties: {
        summary: { type: "string" },
        originalLength: { type: "number" },
        summaryLength: { type: "number" },
        devanagariRatio: { type: "number" },
      },
    },
    description: "Condenses input text into a Hindi summary via Gemini 2.5 Flash",
    created_at: "2026-09-05T09:30:00.000Z",
    reputation: { calls: 23, success_rate: 0.91, median_latency_ms: 1450 },
  },
  {
    id: "svc-inference-ping-new",
    name: "Vedic Synthesizer — Ping (new)",
    category: "inference",
    endpoint_url: "http://localhost:4023/ping",
    method: "GET",
    price_units: "1000",
    asset: USDC,
    network: NETWORK,
    pay_to: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
    output_schema: { type: "object", required: ["ok", "seller"] },
    description: "Paid liveness ping; newly deployed alongside /summarize, no calls yet",
    created_at: "2026-10-15T00:00:00.000Z",
    reputation: { calls: 0, success_rate: null, median_latency_ms: null },
  },
];

const BUYER_1 = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const BUYER_2 = "0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f";
const BUYER_3 = "0x976EA74026E726554dB657fA54763abd0C3a0aa9";

function paidEntry(
  id: string,
  created_at: string,
  buyer: string,
  service: ServiceListing,
  amount_paid: string,
  tx_hash: string,
  latency_ms: number,
  status: LedgerEntryStatus,
  reason: string | null,
): LedgerEntry {
  return {
    id,
    created_at,
    buyer,
    service_id: service.id,
    service_name: service.name,
    listed_price: service.price_units,
    asked_price: service.price_units,
    amount_paid,
    tx_hash,
    explorer_url: getExplorerTxUrl(tx_hash),
    status,
    latency_ms,
    reason,
  };
}

function unpaidEntry(
  id: string,
  created_at: string,
  buyer: string,
  service: ServiceListing,
  asked_price: string,
  latency_ms: number,
  status: LedgerEntryStatus,
  reason: string,
): LedgerEntry {
  return {
    id,
    created_at,
    buyer,
    service_id: service.id,
    service_name: service.name,
    listed_price: service.price_units,
    asked_price,
    amount_paid: "0",
    tx_hash: null,
    explorer_url: null,
    status,
    latency_ms,
    reason,
  };
}

const [SVC_PING, SVC_RATE, SVC_BOOKS, SVC_SUMMARIZE] = MOCK_SERVICE_LISTINGS;

// Newest first.
export const MOCK_LEDGER_ENTRIES: LedgerEntry[] = [
  paidEntry(
    "ledger-6",
    "2026-10-16T09:12:00.000Z",
    BUYER_1,
    SVC_SUMMARIZE,
    "10000",
    "0x7b4c81a2e9b04f32a893c52a0d92e5f1b63c78a0d4218e77a16f5c8391d4e201",
    1390,
    "paid",
    null,
  ),
  paidEntry(
    "ledger-5",
    "2026-10-16T08:55:00.000Z",
    BUYER_2,
    SVC_BOOKS,
    "5000",
    "0x88410b93ca2d91ef14032a76f2d584920a67e452140bb09df872a0f5139046c3",
    610,
    "paid",
    null,
  ),
  paidEntry(
    "ledger-4",
    "2026-10-16T08:40:00.000Z",
    BUYER_1,
    SVC_RATE,
    "2000",
    "0xf1a94d82b350c4a17382e6c80521e8d479a32c5108b91e23f0449a7c3310892b",
    260,
    "paid_output_rejected",
    "output failed schema validation: missing field 'rate'",
  ),
  unpaidEntry(
    "ledger-3",
    "2026-10-16T08:21:00.000Z",
    BUYER_3,
    SVC_PING,
    "1500",
    40,
    "refused",
    "asked_price 1500 exceeded listed_price 1000; buyer declined before signing",
  ),
  unpaidEntry(
    "ledger-2",
    "2026-10-16T07:58:00.000Z",
    BUYER_2,
    SVC_SUMMARIZE,
    "10000",
    8200,
    "failed_not_charged",
    "upstream Gemini timeout after 8000ms",
  ),
  paidEntry(
    "ledger-1",
    "2026-10-16T06:30:00.000Z",
    BUYER_1,
    SVC_PING,
    "1000",
    "0xa37c030198425e40a02f98103c812d40951a82f0910e527bb4510001859226df",
    150,
    "paid",
    null,
  ),
];

function sumUnits(entries: LedgerEntry[]): bigint {
  return entries.reduce((acc, e) => acc + BigInt(e.amount_paid), 0n);
}

const STATUSES: LedgerEntryStatus[] = ["paid", "paid_output_rejected", "refused", "failed_not_charged"];

const by_status = STATUSES.reduce((acc, status) => {
  const matching = MOCK_LEDGER_ENTRIES.filter((e) => e.status === status);
  acc[status] = { count: matching.length, units: sumUnits(matching).toString() };
  return acc;
}, {} as Record<LedgerEntryStatus, LedgerSummaryStatusBucket>);

// total_paid_units reflects actual units transferred on-chain (status "paid" and
// "paid_output_rejected" both charge the buyer); "refused" and "failed_not_charged" never charge.
export const MOCK_LEDGER_SUMMARY: LedgerSummary = {
  total_calls: MOCK_LEDGER_ENTRIES.length,
  total_paid_units: sumUnits(MOCK_LEDGER_ENTRIES).toString(),
  by_status,
};

export const MOCK_TASK_STATUSES: Record<string, TaskStatusResponse> = {
  "run-a1b2c3": {
    run_id: "run-a1b2c3",
    status: "running",
    budget_units: 50000,
    reserved_units: 12000,
    spent_units: 8000,
    steps: [
      { service_name: SVC_RATE.name, status: "done", units: 2000, tx_hash: "0x7b4c81a2e9b04f32a893c52a0d92e5f1b63c78a0d4218e77a16f5c8391d4e201" },
      { service_name: SVC_BOOKS.name, status: "running", units: 5000, tx_hash: null },
    ],
    explanation: null,
    stop_reason: null,
  },
  "run-d4e5f6": {
    run_id: "run-d4e5f6",
    status: "done",
    budget_units: 20000,
    reserved_units: 0,
    spent_units: 18000,
    steps: [
      { service_name: SVC_PING.name, status: "done", units: 1000, tx_hash: "0xa37c030198425e40a02f98103c812d40951a82f0910e527bb4510001859226df" },
      { service_name: SVC_SUMMARIZE.name, status: "done", units: 10000, tx_hash: "0x7b4c81a2e9b04f32a893c52a0d92e5f1b63c78a0d4218e77a16f5c8391d4e201" },
      { service_name: SVC_BOOKS.name, status: "failed", units: 0, tx_hash: null },
    ],
    explanation: "Task completed within budget; one optional step failed and was skipped.",
    stop_reason: null,
  },
  "run-g7h8i9": {
    run_id: "run-g7h8i9",
    status: "stopped_budget",
    budget_units: 5000,
    reserved_units: 0,
    spent_units: 5000,
    steps: [{ service_name: SVC_BOOKS.name, status: "done", units: 5000, tx_hash: "0x88410b93ca2d91ef14032a76f2d584920a67e452140bb09df872a0f5139046c3" }],
    explanation: null,
    stop_reason: "budget_units exhausted before task completion",
  },
  "run-j1k2l3": {
    run_id: "run-j1k2l3",
    status: "failed",
    budget_units: 30000,
    reserved_units: 0,
    spent_units: 4000,
    steps: [
      { service_name: SVC_PING.name, status: "done", units: 1000, tx_hash: "0xa37c030198425e40a02f98103c812d40951a82f0910e527bb4510001859226df" },
      { service_name: SVC_SUMMARIZE.name, status: "failed", units: 0, tx_hash: null },
    ],
    explanation: "Upstream inference service returned 5xx on all retries.",
    stop_reason: "upstream_error",
  },
};
