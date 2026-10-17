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
  latency_ms: number | null;
}

export interface ServiceItem {
  id: string;
  seller_id: string;
  name: string;
  description: string;
  category: 'data' | 'inference' | 'scraping' | 'product-search';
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
