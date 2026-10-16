// API and Domain Types for Kurukshetra Agent Economy Dashboard

export type SellerId = "data" | "scraping" | "inference" | "adversarial";

export interface ServiceEndpoint {
  id: string;
  method: "GET" | "POST";
  path: string;
  priceUnits: string; // Base integer USDC units (6 decimals)
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  timeoutMs?: number;
}

export interface SellerAgent {
  id: SellerId;
  name: string;
  category: "Market Data" | "Web Intelligence" | "AI Inference" | "Security Testing";
  description: string;
  payTo: string;
  network: string;
  port: number;
  url: string;
  status: "online" | "degraded" | "offline";
  services: ServiceEndpoint[];
  lastChecked: string;
}

export interface PaymentClaim {
  id: number;
  sigHash: string;
  authKey: string | null;
  sellerId: string;
  route: string;
  createdAt: string;
}

export interface LedgerTransaction {
  id: string;
  txHash: string;
  network: string;
  sellerId: SellerId;
  route: string;
  payerAddress: string;
  payToAddress: string;
  amountUnits: string; // Base integer USDC units
  status: "settled" | "failed" | "rejected";
  timestamp: string;
  blockNumber: number;
  errorCode?: string;
  errorDetail?: string;
}

export interface HealthResponse {
  ok: boolean;
  seller: string;
  payTo: string;
  network: string;
}

export interface SchemaResponse {
  seller: string;
  network: string;
  asset: string;
  payTo: string;
  services: ServiceEndpoint[];
}

export interface MarketplaceMetrics {
  totalSettledVolumeUnits: string;
  totalSettledCount: number;
  totalClaimsCount: number;
  activeSellersCount: number;
  averageLatencyMs: number;
}
