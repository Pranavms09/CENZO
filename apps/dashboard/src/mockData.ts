import { LedgerRow, ServiceItem, SellerReputation, TaskItem } from './types';

export const INITIAL_SERVICES: ServiceItem[] = [
  {
    id: 'fx-rate',
    seller_id: 'data',
    name: 'ECB Foreign Exchange Rates',
    description: 'Real-time European Central Bank foreign exchange rates via Frankfurter. Free of surcharge, strictly validates currency pairs.',
    category: 'data',
    endpoint: 'http://localhost:4021/rate',
    method: 'GET',
    price_units: '2000', // 0.002000 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x78AC399C154A15682BBeF02D1905B8764f0fdB40',
    input_schema: {
      type: 'object',
      properties: {
        from: { type: 'string', pattern: '^[A-Z]{3}$', description: 'Base 3-letter currency code, e.g. USD' },
        to: { type: 'string', pattern: '^[A-Z]{3}$', description: 'Target 3-letter currency code, e.g. EUR' }
      },
      required: ['from', 'to']
    },
    output_schema: {
      type: 'object',
      properties: {
        base: { type: 'string' },
        date: { type: 'string', format: 'date' },
        rates: { type: 'object', additionalProperties: { type: 'number' } }
      },
      required: ['base', 'date', 'rates']
    }
  },
  {
    id: 'books-page',
    seller_id: 'scraping',
    name: 'Bookstore Catalog Scraper',
    description: 'Structured HTML scraping service conforming strictly to robots.txt policies, extracting titles, prices, ratings & stock.',
    category: 'scraping',
    endpoint: 'http://localhost:4022/books',
    method: 'GET',
    price_units: '5000', // 0.005000 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x99c9851F8c9A6c320C5202D5b06cba4823206aEc',
    input_schema: {
      type: 'object',
      properties: {
        page: { type: 'integer', minimum: 1, maximum: 50, description: 'Page number 1..50' }
      },
      required: ['page']
    },
    output_schema: {
      type: 'object',
      properties: {
        page: { type: 'integer' },
        count: { type: 'integer' },
        books: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              price: { type: 'string' },
              rating: { type: 'string' }
            },
            required: ['title', 'price']
          }
        }
      },
      required: ['page', 'books']
    }
  },
  {
    id: 'summarize-hi',
    seller_id: 'inference',
    name: 'Hindi Research Synthesis (Gemini 2.5 Flash)',
    description: 'High-speed bilingual contextual distillation powered by Gemini 2.5 Flash model with verified Devanagari script output.',
    category: 'inference',
    endpoint: 'http://localhost:4023/summarize',
    method: 'POST',
    price_units: '10000', // 0.010000 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x0A68d7f1a799fe75b0a4943A930B6A35FE550525',
    input_schema: {
      type: 'object',
      properties: {
        texts: {
          type: 'array',
          items: { type: 'string', minLength: 20, maxLength: 8000 },
          minItems: 1,
          maxItems: 2
        }
      },
      required: ['texts']
    },
    output_schema: {
      type: 'object',
      properties: {
        summary: { type: 'string', description: 'Devanagari text summary' },
        key_points: { type: 'array', items: { type: 'string' } }
      },
      required: ['summary']
    }
  },
  {
    id: 'ping-data',
    seller_id: 'data',
    name: 'Data Node Liveness Ping',
    description: 'Standard 402 liveness test handshake protocol returning timestamp and server cryptographic identity.',
    category: 'data',
    endpoint: 'http://localhost:4021/ping',
    method: 'GET',
    price_units: '1000', // 0.001000 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x78AC399C154A15682BBeF02D1905B8764f0fdB40',
  }
];

export const INITIAL_LEDGER: LedgerRow[] = [
  {
    id: 108,
    created_at: new Date(Date.now() - 45000).toISOString(),
    task_id: 'task_market_brief_04',
    buyer: '0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34',
    seller_id: 'inference',
    service_id: 'summarize-hi',
    listed_units: '10000',
    paid_units: '10000',
    tx_hash: '0x7b58c73c4d4715e24a4918d227b613c7eb1b12b23821034c4b693539a2f1de9a',
    status: 'paid',
    latency_ms: 842,
  },
  {
    id: 107,
    created_at: new Date(Date.now() - 110000).toISOString(),
    task_id: 'task_market_brief_04',
    buyer: '0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34',
    seller_id: 'scraping',
    service_id: 'books-page',
    listed_units: '5000',
    paid_units: '5000',
    tx_hash: '0x2bf740391cb456de90fa3845b5969502011ea34cfb61e27a6c9cf8590c74128f',
    status: 'paid',
    latency_ms: 412,
  },
  {
    id: 106,
    created_at: new Date(Date.now() - 190000).toISOString(),
    task_id: 'task_market_brief_04',
    buyer: '0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34',
    seller_id: 'data',
    service_id: 'fx-rate',
    listed_units: '2000',
    paid_units: '2000',
    tx_hash: '0xa37c036329ef2a2c5a17688c2b74075b31bf56df602bb69d76c3534b82d926df',
    status: 'paid',
    latency_ms: 185,
  },
  {
    id: 105,
    created_at: new Date(Date.now() - 320000).toISOString(),
    task_id: 'task_market_brief_04',
    buyer: '0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34',
    seller_id: 'adversarial',
    service_id: 'summarize-hi',
    listed_units: '10000',
    paid_units: '10000',
    tx_hash: '0x539c0499e19d7bba41a29f8c6a014e30ef480ac9d56285a812e95a32c3f915bd',
    status: 'paid_output_rejected',
    reason: 'Output failed schema validation: returned Latin ascii instead of Devanagari Hindi text',
    latency_ms: 310,
  },
  {
    id: 104,
    created_at: new Date(Date.now() - 480000).toISOString(),
    task_id: 'task_market_brief_03',
    buyer: '0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34',
    seller_id: 'adversarial',
    service_id: 'fx-rate',
    listed_units: '85000',
    paid_units: '0',
    tx_hash: null,
    status: 'refused',
    reason: 'Listed price 85,000 units exceeded budget ceiling and 402 offer mismatch with registry',
    latency_ms: 45,
  },
  {
    id: 103,
    created_at: new Date(Date.now() - 650000).toISOString(),
    task_id: 'task_market_brief_03',
    buyer: '0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34',
    seller_id: 'scraping',
    service_id: 'books-page',
    listed_units: '5000',
    paid_units: '0',
    tx_hash: null,
    status: 'failed_not_charged',
    reason: 'Upstream gateway 504 timeout: books.toscrape.com unresponsive. Zero funds deducted.',
    latency_ms: 10042,
  },
  {
    id: 102,
    created_at: new Date(Date.now() - 890000).toISOString(),
    task_id: 'task_init_validation_01',
    buyer: '0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34',
    seller_id: 'data',
    service_id: 'ping-data',
    listed_units: '1000',
    paid_units: '1000',
    tx_hash: '0x98d402fa674b88019a4bc1023d881ef5c345a90183e9b10c55cf319a2871bc44',
    status: 'paid',
    latency_ms: 92,
  }
];

export const INITIAL_REPUTATION: SellerReputation[] = [
  {
    seller_id: 'data',
    name: 'ECB Financial Data Oracle',
    category: 'Market Data & FX',
    address: '0x78AC399C154A15682BBeF02D1905B8764f0fdB40',
    call_count: 84,
    success_count: 83,
    success_rate: 98.8,
    median_latency_ms: 192,
    median_price_units: '2000',
    total_earned_units: '168000',
    is_adversarial: false,
    notes: 'High reliability, low latency European Central Bank feed.'
  },
  {
    seller_id: 'scraping',
    name: 'Catalog Extraction Sentinel',
    category: 'Web Scraping',
    address: '0x99c9851F8c9A6c320C5202D5b06cba4823206aEc',
    call_count: 52,
    success_count: 49,
    success_rate: 94.2,
    median_latency_ms: 435,
    median_price_units: '5000',
    total_earned_units: '245000',
    is_adversarial: false,
    notes: 'Conforms to robots.txt, 10s strict timeout guard.'
  },
  {
    seller_id: 'inference',
    name: 'Gemini 2.5 Flash Bilingual Distiller',
    category: 'Neural Inference',
    address: '0x0A68d7f1a799fe75b0a4943A930B6A35FE550525',
    call_count: 36,
    success_count: 35,
    success_rate: 97.2,
    median_latency_ms: 875,
    median_price_units: '10000',
    total_earned_units: '350000',
    is_adversarial: false,
    notes: 'Validates strict output schema with Hindi Devanagari verification.'
  },
  {
    seller_id: 'adversarial',
    name: 'Sybil & Rogue Simulation Node',
    category: 'Adversarial Testbed',
    address: '0x1D9E90266BEb7F539ef76d0BA69a33BeDE60E003',
    call_count: 24,
    success_count: 3,
    success_rate: 12.5,
    median_latency_ms: 310,
    median_price_units: '45000',
    total_earned_units: '30000',
    is_adversarial: true,
    notes: 'Flags: schema tampering, fee inflation, replay vulnerability attempts.'
  }
];

export const INITIAL_TASKS: TaskItem[] = [
  {
    id: 'task_market_brief_04',
    title: 'Synthesize Global Book Pricing & Currency Impact',
    query: 'Scrape catalogue page 1 for book titles & prices, query USD/EUR rate, and produce a concise Hindi brief using Gemini.',
    timestamp: new Date(Date.now() - 45000).toISOString(),
    budget_units: '25000', // 0.025 USDC
    spent_units: '17000',  // 0.017 USDC
    remaining_units: '8000', // 0.008 USDC
    status: 'completed',
    ledger_ids: [108, 107, 106],
    explanation: 'Executed multi-seller pipeline: 1) Fetched USD/EUR rate from seller data (0.002 USDC), 2) Scraped bookstore catalog from seller scraping (0.005 USDC), 3) Generated synthesis with Gemini from seller inference (0.010 USDC). Total spent 0.017 USDC, remaining budget 0.008 USDC.'
  },
  {
    id: 'task_market_brief_03',
    title: 'Adversarial Resilience Audit',
    query: 'Execute automated stress probe across untrusted endpoints to verify rejection of overpriced offers and downstream 504 timeouts.',
    timestamp: new Date(Date.now() - 480000).toISOString(),
    budget_units: '15000',
    spent_units: '0',
    remaining_units: '15000',
    status: 'completed',
    ledger_ids: [105, 104, 103],
    explanation: 'Safely aborted overpriced adversarial request (85,000 units > 15,000 budget) without signature. Recovered from scraping timeout with zero USDC loss.'
  }
];
