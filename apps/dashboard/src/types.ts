export type PaymentStatus = 
  | 'paid' 
  | 'paid_output_rejected' 
  | 'refused' 
  | 'failed_not_charged';

export interface LedgerRow {
  id: string | number;
  created_at: string;
  task_id: string;
  buyer: string;
  seller_id: string;
  service_id: string;
  listed_units: string;
  paid_units: string;
  tx_hash: string | null;
  status: PaymentStatus;
  reason?: string | null;
  latency_ms: number;
}

export interface ServiceItem {
  id: string;
  seller_id: string;
  name: string;
  description: string;
  category: 'data' | 'inference' | 'scraping';
  endpoint: string;
  method: 'GET' | 'POST';
  price_units: string;
  network: string;
  asset: string;
  pay_to: string;
  input_schema?: Record<string, unknown>;
  output_schema?: Record<string, unknown>;
}

export interface SellerReputation {
  seller_id: string;
  name: string;
  category: string;
  address: string;
  call_count: number;
  success_count: number;
  success_rate: number;
  median_latency_ms: number;
  median_price_units: string;
  total_earned_units: string;
  is_adversarial?: boolean;
  notes?: string;
}

export interface TaskItem {
  id: string;
  title: string;
  query: string;
  timestamp: string;
  budget_units: string;
  spent_units: string;
  remaining_units: string;
  status: 'completed' | 'in_progress' | 'failed';
  ledger_ids: (string | number)[];
  explanation: string;
}

export interface StepItem {
  n: number;
  title: string;
  body: string;
  cost: string;
  status?: 'pending' | 'running' | 'success' | 'refused' | 'rejected' | 'failed';
}

export interface GuardItem {
  id: string;
  name: string;
  cls: string;
  state: string;
  rule: string;
  last: string;
}

export interface StretchFeature {
  id: string;
  name: string;
  body: string;
  action: string;
}

export interface FlowStep {
  n: number;
  who: string;
  what: string;
}

export interface PolicySettings {
  maxPerCallUsdc: number;
  dailyCapUsdc: number;
  requireApprovalAboveUsdc: number;
  allowedNetworks: string[];
}

export interface DisputeItem {
  id: string;
  rowId: number | string;
  seller: string;
  service: string;
  amountUnits: string;
  reason: string;
  status: 'open' | 'investigating' | 'refunded' | 'rejected';
  createdAt: string;
}

