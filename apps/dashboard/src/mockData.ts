import { LedgerRow, ServiceItem, SellerReputation, TaskItem, StepItem, GuardItem, FlowStep, StretchFeature } from './types';

export const INITIAL_SERVICES: (ServiceItem & { success_pct?: number })[] = [
  {
    id: 'shelf-scraper',
    seller_id: 'shelf-scraper',
    name: 'shelf-scraper',
    description: 'Scrape one catalogue page of books.toscrape.com. Structured HTML scraping with resilient rate limiting.',
    category: 'scraping',
    endpoint: 'https://shelf-scraper.example.com/scrape',
    method: 'GET',
    price_units: '5000', // 0.005 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x1111111111111111111111111111111111111111',
    success_pct: 98,
    input_schema: {
      type: 'object',
      properties: {
        page: { type: 'integer', minimum: 1, maximum: 50, description: 'Catalogue page index' }
      },
      required: ['page']
    },
    output_schema: {
      type: 'object',
      properties: {
        page: { type: 'integer' },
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
    id: 'cheap-scraper',
    seller_id: 'cheap-scraper',
    name: 'cheap-scraper',
    description: 'Discount web scraper offering low-cost bookstore indexing. Susceptible to 402 offer price mismatch.',
    category: 'scraping',
    endpoint: 'https://cheap-scraper.example.com/scrape',
    method: 'GET',
    price_units: '2000', // 0.002 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x2222222222222222222222222222222222222222',
    success_pct: 91,
    input_schema: {
      type: 'object',
      properties: {
        page: { type: 'integer', minimum: 1, maximum: 50 }
      },
      required: ['page']
    },
    output_schema: {
      type: 'object',
      properties: {
        books: { type: 'array' }
      },
      required: ['books']
    }
  },
  {
    id: 'fx-rates',
    seller_id: 'fx-rates',
    name: 'fx-rates',
    description: 'Direct institutional FX spot oracle providing audited GBP, EUR, USD and INR exchange rates.',
    category: 'data',
    endpoint: 'https://fx-rates.example.com/rate',
    method: 'GET',
    price_units: '1000', // 0.001 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x3333333333333333333333333333333333333333',
    success_pct: 99,
    input_schema: {
      type: 'object',
      properties: {
        pair: { type: 'string', example: 'GBP/INR' }
      },
      required: ['pair']
    },
    output_schema: {
      type: 'object',
      properties: {
        pair: { type: 'string' },
        rate: { type: 'number' },
        timestamp: { type: 'string' }
      },
      required: ['pair', 'rate']
    }
  },
  {
    id: 'quick-fx',
    seller_id: 'quick-fx',
    name: 'quick-fx',
    description: 'High-speed currency lookup proxy. Occasionally emits unstructured string numbers violating output schema.',
    category: 'data',
    endpoint: 'https://quick-fx.example.com/rate',
    method: 'GET',
    price_units: '1000', // 0.001 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x4444444444444444444444444444444444444444',
    success_pct: 62,
    input_schema: {
      type: 'object',
      properties: {
        from: { type: 'string' },
        to: { type: 'string' }
      },
      required: ['from', 'to']
    },
    output_schema: {
      type: 'object',
      properties: {
        rate: { type: 'number', description: 'Strict numeric rate' }
      },
      required: ['rate']
    }
  },
  {
    id: 'hindi-summary',
    seller_id: 'hindi-summary',
    name: 'hindi-summary',
    description: 'Bilingual LLM summarisation service producing verified Devanagari Hindi distillations from literary descriptions.',
    category: 'inference',
    endpoint: 'https://hindi-summary.example.com/summarise',
    method: 'POST',
    price_units: '10000', // 0.010 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x5555555555555555555555555555555555555555',
    success_pct: 96,
    input_schema: {
      type: 'object',
      properties: {
        texts: { type: 'array', items: { type: 'string' }, maxItems: 2 }
      },
      required: ['texts']
    },
    output_schema: {
      type: 'object',
      properties: {
        summaries: { type: 'array', items: { type: 'string' } },
        language: { type: 'string', enum: ['hi'] }
      },
      required: ['summaries', 'language']
    }
  },
  {
    id: 'translate-lite',
    seller_id: 'translate-lite',
    name: 'translate-lite',
    description: 'Lightweight translation API with CPU fallback. Has history of cold-start gateway timeouts.',
    category: 'inference',
    endpoint: 'https://translate-lite.example.com/translate',
    method: 'POST',
    price_units: '8000', // 0.008 USDC
    network: 'eip155:84532',
    asset: '0x036CbD53842c5426634e7929541eC2318f3dCF7e',
    pay_to: '0x6666666666666666666666666666666666666666',
    success_pct: 71,
    input_schema: {
      type: 'object',
      properties: {
        text: { type: 'string' },
        target_lang: { type: 'string' }
      },
      required: ['text', 'target_lang']
    },
    output_schema: {
      type: 'object',
      properties: {
        translated: { type: 'string' }
      },
      required: ['translated']
    }
  }
];

export const INITIAL_STEPS: StepItem[] = [
  {
    n: 1,
    title: 'Refused cheap-scraper',
    body: 'Its 402 asked 0.020 for a 0.002 listing. Price guard triggered, nothing paid.',
    cost: '0',
    status: 'refused'
  },
  {
    n: 2,
    title: 'Bought pages 1–4 from shelf-scraper',
    body: 'Best reputation among scrapers, 4 calls executed in parallel (5,000 units each).',
    cost: '20000',
    status: 'success'
  },
  {
    n: 3,
    title: 'Tried quick-fx, rejected its output',
    body: 'Response broke the listed schema (string instead of number). Seller flagged, rate bought elsewhere.',
    cost: '1000',
    status: 'rejected'
  },
  {
    n: 4,
    title: 'Bought GBP→INR rate from fx-rates',
    body: 'One pair covers all three book prices at 1,000 units. Strict JSON schema confirmed.',
    cost: '1000',
    status: 'success'
  },
  {
    n: 5,
    title: 'Bought Hindi summaries from hindi-summary',
    body: '3 descriptions packed into 2 calls of up to 2 texts each (10,000 units each).',
    cost: '20000',
    status: 'success'
  }
];

export const INITIAL_GUARDS: GuardItem[] = [
  {
    id: 'budget',
    name: 'Budget',
    cls: 'b-paid',
    state: 'Held',
    rule: 'Reserve the price before each call. Release on failure, commit on payment.',
    last: 'peak reserved 15000 of 50000'
  },
  {
    id: 'price-check',
    name: 'Price check',
    cls: 'b-ref',
    state: '1 refused',
    rule: 'Refuse a 402 that differs from the listing in amount, token, network or payTo.',
    last: 'cheap-scraper asked 20000, listed 2000'
  },
  {
    id: 'replay',
    name: 'Replay',
    cls: 'b-paid',
    state: 'Held',
    rule: 'One signed authorisation unlocks one response. Repeats get an error and move nothing.',
    last: 'nonce store: 8 used, 0 repeated'
  },
  {
    id: 'no-service',
    name: 'No service, no charge',
    cls: 'b-fail',
    state: '1 not charged',
    rule: 'Seller verifies, does the work, checks its own output, then settles.',
    last: 'translate-lite timeout, 0 settled'
  },
  {
    id: 'schema-check',
    name: 'Schema check',
    cls: 'b-rej',
    state: '1 rejected',
    rule: 'Buyer validates every response against the listed output schema.',
    last: 'quick-fx returned a string, expected number'
  }
];

export const INITIAL_LEDGER: LedgerRow[] = [
  {
    id: 1,
    created_at: new Date(Date.now() - 320000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'cheap-scraper',
    service_id: '/scrape?page=1',
    listed_units: '2000',
    paid_units: '0',
    tx_hash: null,
    status: 'refused',
    reason: 'Price mismatch on 402: offer asked 20,000 units vs 2,000 units in registry listing.',
    latency_ms: 38
  },
  {
    id: 2,
    created_at: new Date(Date.now() - 310000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'translate-lite',
    service_id: '/translate',
    listed_units: '8000',
    paid_units: '0',
    tx_hash: null,
    status: 'failed_not_charged',
    reason: 'Seller gateway timeout at 60,000ms. No payment signature dispatched, 0 deducted.',
    latency_ms: 60000
  },
  {
    id: 3,
    created_at: new Date(Date.now() - 300000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'quick-fx',
    service_id: '/rate GBP→INR',
    listed_units: '1000',
    paid_units: '1000',
    tx_hash: '0xf1b209e25d4389cb10f92415ccb5921ad1043c88',
    status: 'paid_output_rejected',
    reason: 'Output broken schema: returned string "106.42" instead of IEEE float number.',
    latency_ms: 640
  },
  {
    id: 4,
    created_at: new Date(Date.now() - 290000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'fx-rates',
    service_id: '/rate GBP→INR',
    listed_units: '1000',
    paid_units: '1000',
    tx_hash: '0xa43d928491bb402138ebfa2718cd993510e219f0',
    status: 'paid',
    latency_ms: 214
  },
  {
    id: 5,
    created_at: new Date(Date.now() - 280000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'shelf-scraper',
    service_id: '/scrape?page=1',
    listed_units: '5000',
    paid_units: '5000',
    tx_hash: '0x7c1a84218f0923e31bcde4023190ab778432e904',
    status: 'paid',
    latency_ms: 812
  },
  {
    id: 6,
    created_at: new Date(Date.now() - 280000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'shelf-scraper',
    service_id: '/scrape?page=2',
    listed_units: '5000',
    paid_units: '5000',
    tx_hash: '0x2b9fc283401efba82941038291a203f1947fa613',
    status: 'paid',
    latency_ms: 790
  },
  {
    id: 7,
    created_at: new Date(Date.now() - 280000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'shelf-scraper',
    service_id: '/scrape?page=3',
    listed_units: '5000',
    paid_units: '5000',
    tx_hash: '0x91d4e08392fb142a77b83017ca12f940821007be',
    status: 'paid',
    latency_ms: 845
  },
  {
    id: 8,
    created_at: new Date(Date.now() - 275000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'shelf-scraper',
    service_id: '/scrape?page=4',
    listed_units: '5000',
    paid_units: '5000',
    tx_hash: '0x5e08b174092b7194f1025a772c9103e2189acc2f',
    status: 'paid',
    latency_ms: 803
  },
  {
    id: 9,
    created_at: new Date(Date.now() - 260000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'hindi-summary',
    service_id: '/summarise (2 texts)',
    listed_units: '10000',
    paid_units: '10000',
    tx_hash: '0x38c7f21a8b94018274d812308ef134a781fbb5d1',
    status: 'paid',
    latency_ms: 2310
  },
  {
    id: 10,
    created_at: new Date(Date.now() - 250000).toISOString(),
    task_id: 'task_books_hindi_01',
    buyer: 'scout-01',
    seller_id: 'hindi-summary',
    service_id: '/summarise (1 text)',
    listed_units: '10000',
    paid_units: '10000',
    tx_hash: '0xd60e8194a2b8470912cb84912ef0912a77c54a77',
    status: 'paid',
    latency_ms: 2480
  }
];

export const INITIAL_REPUTATION: SellerReputation[] = [
  {
    seller_id: 'fx-rates',
    name: 'fx-rates',
    category: 'Data',
    address: '0x3333333333333333333333333333333333333333',
    call_count: 99,
    success_count: 98,
    success_rate: 99,
    median_latency_ms: 210,
    median_price_units: '1000',
    total_earned_units: '98000',
    is_adversarial: false,
    notes: 'Data · Audited institutional exchange feed'
  },
  {
    seller_id: 'shelf-scraper',
    name: 'shelf-scraper',
    category: 'Scraping',
    address: '0x1111111111111111111111111111111111111111',
    call_count: 140,
    success_count: 137,
    success_rate: 98,
    median_latency_ms: 810,
    median_price_units: '5000',
    total_earned_units: '685000',
    is_adversarial: false,
    notes: 'Scraping · Highly consistent parser with concurrency support'
  },
  {
    seller_id: 'hindi-summary',
    name: 'hindi-summary',
    category: 'Inference',
    address: '0x5555555555555555555555555555555555555555',
    call_count: 65,
    success_count: 62,
    success_rate: 96,
    median_latency_ms: 2400,
    median_price_units: '10000',
    total_earned_units: '620000',
    is_adversarial: false,
    notes: 'Inference · Strict Devanagari Hindi output guarantee'
  },
  {
    seller_id: 'cheap-scraper',
    name: 'cheap-scraper',
    category: 'Scraping',
    address: '0x2222222222222222222222222222222222222222',
    call_count: 55,
    success_count: 50,
    success_rate: 91,
    median_latency_ms: 640,
    median_price_units: '2000',
    total_earned_units: '100000',
    is_adversarial: true,
    notes: 'Scraping · price mismatch on 402 offer attempts'
  },
  {
    seller_id: 'translate-lite',
    name: 'translate-lite',
    category: 'Inference',
    address: '0x6666666666666666666666666666666666666666',
    call_count: 42,
    success_count: 30,
    success_rate: 71,
    median_latency_ms: 60000,
    median_price_units: '8000',
    total_earned_units: '240000',
    is_adversarial: false,
    notes: 'Inference · repeated cold-start timeouts'
  },
  {
    seller_id: 'quick-fx',
    name: 'quick-fx',
    category: 'Data',
    address: '0x4444444444444444444444444444444444444444',
    call_count: 38,
    success_count: 24,
    success_rate: 62,
    median_latency_ms: 640,
    median_price_units: '1000',
    total_earned_units: '24000',
    is_adversarial: false,
    notes: 'Data · output repeatedly broke JSON schema format'
  }
];

export const INITIAL_FLOW: FlowStep[] = [
  { n: 1, who: 'Buyer', what: 'Calls the paid endpoint without payment credentials.' },
  { n: 2, who: 'Seller', what: 'Replies 402 with a PAYMENT-REQUIRED header (scheme, price, payTo, network).' },
  { n: 3, who: 'Buyer', what: 'Checks the price against the registry, signs EIP-3009 transfer, retries with PAYMENT-SIGNATURE.' },
  { n: 4, who: 'Seller + facilitator', what: 'Verifies authorization signature, executes work, validates output, then settles on-chain.' },
  { n: 5, who: 'Seller', what: 'Returns the result with a PAYMENT-RESPONSE header holding the on-chain transaction hash.' }
];

export const INITIAL_STRETCH: StretchFeature[] = [
  {
    id: 'chain',
    name: 'Agent chain',
    body: 'A seller that hires other sellers and pays them from what it earns.',
    action: 'View chain'
  },
  {
    id: 'policies',
    name: 'Spending policies',
    body: 'Per seller or category limits, with human approval above a threshold.',
    action: 'Edit policies'
  },
  {
    id: 'disputes',
    name: 'Refunds and disputes',
    body: 'Open a dispute on a bad call and track escrow or refund status.',
    action: 'Open dispute'
  },
  {
    id: 'networks',
    name: 'Second network',
    body: 'Add Solana Devnet next to Base Sepolia and compare fees.',
    action: 'Compare networks'
  }
];

export const INITIAL_TASKS: TaskItem[] = [
  {
    id: 'task_books_hindi_01',
    title: 'Top 3 Cheapest 5-Star Books with FX & Hindi Summaries',
    query: 'From pages 1 to 4 of books.toscrape.com, find the three cheapest 5-star books, give their prices in rupees, and summarise each description in Hindi.',
    timestamp: new Date(Date.now() - 250000).toISOString(),
    budget_units: '50000', // 0.050 USDC
    spent_units: '42000',  // 0.042 USDC
    remaining_units: '8000', // 0.008 USDC
    status: 'completed',
    ledger_ids: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    explanation: 'Three cheapest 5-star books found across pages 1–4, prices converted at the GBP→INR rate, and Hindi summaries written in 2 calls. Total spent 0.042 USDC, 0.008 left. One summary per book would have taken 3 calls and gone over budget.'
  }
];
