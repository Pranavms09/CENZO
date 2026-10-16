import { ENV } from "../config/env";
import type { SellerAgent, PaymentClaim, LedgerTransaction, MarketplaceMetrics, SchemaResponse, HealthResponse } from "../types/api";
import { MOCK_SELLERS, MOCK_PAYMENT_CLAIMS, MOCK_LEDGER_TRANSACTIONS, MOCK_METRICS } from "./mockData";
import type { TaskSubmitRequest, TaskSubmitResponse, TaskStatusResponse, LedgerEntry, LedgerSummary, LedgerResponse, ServiceListing, ServicesResponse } from "../types/contracts";
import { mockSubmitTask, mockGetTask } from "./mockBuyer";
import { MOCK_LEDGER_ENTRIES, MOCK_LEDGER_SUMMARY, MOCK_SERVICE_LISTINGS } from "./contractFixtures";

// Simulate subtle network latency in mock mode to emulate real RPC/HTTP traffic
const sleep = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

/** Build a readable message from a buyer error response ({ error, detail }). */
async function buyerError(res: Response): Promise<string> {
  let extra = "";
  try {
    const b = await res.json();
    extra = [b?.error, b?.detail].filter((x) => typeof x === "string").join(": ");
  } catch {
    /* body not JSON */
  }
  return `Buyer API responded ${res.status}${extra ? ` (${extra})` : res.statusText ? ` ${res.statusText}` : ""}`;
}

/** The real buyer sends unit amounts as strings; coerce to safe integers and reject anything else. */
function unitsToNumber(v: unknown, field: string): number {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : NaN;
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`Buyer API returned an invalid ${field}`);
  return n;
}

function normalizeTask(raw: any): TaskStatusResponse {
  if (!raw || typeof raw.run_id !== "string" || typeof raw.status !== "string") throw new Error("Buyer API returned an unexpected task shape");
  return {
    run_id: raw.run_id,
    status: raw.status,
    budget_units: unitsToNumber(raw.budget_units, "budget_units"),
    reserved_units: unitsToNumber(raw.reserved_units, "reserved_units"),
    spent_units: unitsToNumber(raw.spent_units, "spent_units"),
    steps: (Array.isArray(raw.steps) ? raw.steps : []).map((st: any) => ({
      service_name: String(st.service_name ?? "unknown"),
      status: String(st.status ?? "unknown"),
      units: unitsToNumber(st.units ?? 0, "step units"),
      tx_hash: typeof st.tx_hash === "string" ? st.tx_hash : null,
      reason: typeof st.reason === "string" ? st.reason : null,
    })),
    explanation: typeof raw.explanation === "string" ? raw.explanation : null,
    stop_reason: typeof raw.stop_reason === "string" ? raw.stop_reason : null,
  };
}

export class ApiClient {
  private useMocks: boolean;

  constructor() {
    this.useMocks = ENV.USE_MOCKS;
  }

  /** Live registry GET. Throws a readable Error on network failure, timeout or non-2xx so pages can show a banner. */
  private async registryGet<T>(path: string): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${ENV.REGISTRY_URL}${path}`, { signal: AbortSignal.timeout(5000) });
    } catch {
      throw new Error(`Cannot reach the registry API at ${ENV.REGISTRY_URL}. Is it running, and does its CORS_ORIGINS allow this origin?`);
    }
    if (!res.ok) throw new Error(`Registry API ${path} responded ${res.status} ${res.statusText}`.trim());
    try {
      return (await res.json()) as T;
    } catch {
      throw new Error(`Registry API ${path} returned invalid JSON`);
    }
  }

  isMockMode(): boolean {
    return this.useMocks;
  }

  setMockMode(enable: boolean): void {
    this.useMocks = enable;
  }

  /** Retrieve all known sellers with live or mock schema details. */
  async getSellers(): Promise<SellerAgent[]> {
    if (this.useMocks) {
      await sleep(150);
      return [...MOCK_SELLERS];
    }

    // Live mode: Probe each configured seller endpoint
    const sellerEntries = Object.entries(ENV.SELLER_URLS) as [keyof typeof ENV.SELLER_URLS, string][];
    const results = await Promise.all(
      sellerEntries.map(async ([id, url]): Promise<SellerAgent> => {
        try {
          const [healthRes, schemaRes] = await Promise.all([
            fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) }),
            fetch(`${url}/schema`, { signal: AbortSignal.timeout(2000) }),
          ]);

          const health: HealthResponse = healthRes.ok ? await healthRes.json() : null;
          const schema: SchemaResponse = schemaRes.ok ? await schemaRes.json() : null;

          return {
            id,
            name: `${id.charAt(0).toUpperCase() + id.slice(1)} Seller`,
            category: id === "data" ? "Market Data" : id === "scraping" ? "Web Intelligence" : "AI Inference",
            description: `Live seller instance running on ${url}`,
            payTo: health?.payTo || schema?.payTo || "0x0000000000000000000000000000000000000000",
            network: health?.network || ENV.NETWORK,
            port: Number(new URL(url).port),
            url,
            status: health?.ok ? "online" : "degraded",
            services: schema?.services || [],
            lastChecked: new Date().toISOString(),
          };
        } catch {
          // If seller server is not running locally, return fallback entry
          const mockMatch = MOCK_SELLERS.find((s) => s.id === id);
          return {
            ...(mockMatch || {
              id,
              name: `${id} Seller`,
              category: "Market Data",
              description: `Configured at ${url}`,
              payTo: "0x0000000000000000000000000000000000000000",
              network: ENV.NETWORK,
              port: Number(new URL(url).port),
              url,
              services: [],
            }),
            status: "offline",
            lastChecked: new Date().toISOString(),
          };
        }
      })
    );

    return results;
  }

  /** Retrieve payment claims recorded for replay protection. */
  async getPaymentClaims(): Promise<PaymentClaim[]> {
    if (this.useMocks) {
      await sleep(100);
      return [...MOCK_PAYMENT_CLAIMS];
    }

    const claims = await this.registryGet<unknown>(`/claims`);
    if (!Array.isArray(claims)) throw new Error("Registry /claims returned an unexpected shape (expected an array)");
    return claims as PaymentClaim[];
  }

  /** Retrieve the settled transaction ledger. */
  async getLedgerTransactions(): Promise<LedgerTransaction[]> {
    if (this.useMocks) {
      await sleep(140);
      return [...MOCK_LEDGER_TRANSACTIONS];
    }

    const txs = await this.registryGet<unknown>(`/ledger`);
    if (!Array.isArray(txs)) throw new Error("Registry /ledger returned an unexpected shape for the legacy transaction list (expected an array)");
    return txs as LedgerTransaction[];
  }

  /** Retrieve the service registry listing (name, category, price, schemas, reputation). */
  async getServices(): Promise<ServiceListing[]> {
    if (this.useMocks) {
      await sleep(130);
      return [...MOCK_SERVICE_LISTINGS];
    }

    const body = await this.registryGet<ServicesResponse>(`/services`);
    return body.services;
  }

  /** Retrieve the per-call ledger (new contract: paid/paid_output_rejected/refused/failed_not_charged). */
  async getLedgerEntries(): Promise<LedgerEntry[]> {
    if (this.useMocks) {
      await sleep(140);
      return [...MOCK_LEDGER_ENTRIES];
    }

    const body = await this.registryGet<LedgerResponse>(`/ledger?limit=100`);
    return body.entries;
  }

  /** Retrieve the ledger summary (counts and paid units per status). */
  async getLedgerSummary(): Promise<LedgerSummary> {
    if (this.useMocks) {
      await sleep(90);
      return { ...MOCK_LEDGER_SUMMARY, by_status: { ...MOCK_LEDGER_SUMMARY.by_status } };
    }

    return await this.registryGet(`/ledger/summary`);
  }

  /** Submit a task to the buyer agent. Throws on any non-2xx or network failure. */
  async submitTask(req: TaskSubmitRequest, signal?: AbortSignal): Promise<TaskSubmitResponse> {
    if (this.useMocks) {
      await sleep(200);
      return mockSubmitTask(req);
    }
    const res = await fetch(`${ENV.BUYER_URL}/tasks`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(req),
      signal,
    });
    if (!res.ok) throw new Error(await buyerError(res));
    const body = await res.json();
    if (!body || typeof body.run_id !== "string") throw new Error("Buyer API response is missing run_id");
    return body;
  }

  /** Fetch the current state of a task run. Throws on any non-2xx or network failure. */
  async getTask(runId: string, signal?: AbortSignal): Promise<TaskStatusResponse> {
    if (this.useMocks) {
      await sleep(60);
      return mockGetTask(runId);
    }
    const res = await fetch(`${ENV.BUYER_URL}/tasks/${encodeURIComponent(runId)}`, { signal });
    if (!res.ok) throw new Error(await buyerError(res));
    return normalizeTask(await res.json());
  }

  /** Aggregate high-level marketplace metrics. */
  async getMetrics(): Promise<MarketplaceMetrics> {
    if (this.useMocks) {
      await sleep(80);
      return { ...MOCK_METRICS };
    }

    const [sellers, claims, txs] = await Promise.all([
      this.getSellers(),
      this.getPaymentClaims(),
      this.getLedgerTransactions(),
    ]);

    const settledTxs = txs.filter((t) => t.status === "settled");
    const totalUnits = settledTxs.reduce((acc, t) => acc + BigInt(t.amountUnits), 0n);

    return {
      totalSettledVolumeUnits: totalUnits.toString(),
      totalSettledCount: settledTxs.length,
      totalClaimsCount: claims.length,
      activeSellersCount: sellers.filter((s) => s.status === "online").length,
      averageLatencyMs: 142,
    };
  }
}

export const apiClient = new ApiClient();
