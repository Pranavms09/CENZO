// Seeds the registry with the reference sellers (data, scraping, inference).
// Reads each seller's free GET /schema or falls back to service definitions if offline.
// Safe to run repeatedly (upsert semantics).
import "dotenv/config";
import { 
  NETWORK, 
  USDC, 
  requireAddress 
} from "../packages/shared/src/index.js";
import { rate } from "../apps/seller/src/services/rate.js";
import { books } from "../apps/seller/src/services/books.js";

const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://localhost:4020";

interface SeedService {
  name: string;
  category: "data" | "inference" | "scraping";
  endpoint_url: string;
  method: "GET" | "POST";
  price_units: string;
  asset: string;
  network: string;
  pay_to: string;
  input_schema: Record<string, unknown>;
  output_schema: Record<string, unknown>;
  description: string;
}

async function tryFetchSchema(url: string): Promise<any | null> {
  try {
    const res = await fetch(`${url}/schema`, { signal: AbortSignal.timeout(1500) });
    if (res.ok) return await res.json();
  } catch {
    // Offline, ignore and use fallback
  }
  return null;
}

async function main() {
  console.log(`Seeding registry at ${REGISTRY_URL}...`);

  // Target sellers and their default ports
  const sellers = [
    {
      id: "data",
      port: 4021,
      category: "data" as const,
      addressVar: "SELLER_DATA_ADDRESS",
      service: rate,
    },
    {
      id: "scraping",
      port: 4022,
      category: "scraping" as const,
      addressVar: "SELLER_SCRAPING_ADDRESS",
      service: books,
    },
    {
      id: "inference",
      port: 4023,
      category: "inference" as const,
      addressVar: "SELLER_INFERENCE_ADDRESS",
      // Inference summarize fallback
      fallback: {
        id: "summarize-hi",
        path: "/summarize",
        method: "POST" as const,
        priceUnits: "10000",
        description: "Summarise 1-2 texts in Hindi using Gemini 2.5 Flash",
        inputSchema: {
          type: "object",
          properties: {
            texts: {
              type: "array",
              items: { type: "string", minLength: 20, maxLength: 8000 },
              minItems: 1,
              maxItems: 2,
            },
          },
          required: ["texts"],
          additionalProperties: false,
        },
        outputSchema: {
          type: "object",
          properties: {
            summary: { type: "string", minLength: 10, maxLength: 4000 },
            key_points: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 10 },
            language: { const: "hi" },
          },
          required: ["summary", "key_points", "language"],
          additionalProperties: false,
        },
      },
    },
  ];

  let registeredCount = 0;

  for (const s of sellers) {
    const defaultUrl = `http://localhost:${s.port}`;
    const sellerUrl = process.env[`SELLER_${s.id.toUpperCase()}_URL`] ?? defaultUrl;
    const liveSchema = await tryFetchSchema(sellerUrl);

    let payTo: string;
    try {
      payTo = liveSchema?.payTo ?? requireAddress(s.addressVar);
    } catch {
      // If address not set in env, skip or alert
      console.warn(`Skipping ${s.id}: ${s.addressVar} not configured`);
      continue;
    }

    const serviceDef = s.service ?? s.fallback;
    const listing: SeedService = {
      name: serviceDef.id,
      category: s.category,
      endpoint_url: `${sellerUrl}${serviceDef.path}`,
      method: serviceDef.method,
      price_units: serviceDef.priceUnits,
      asset: USDC,
      network: NETWORK,
      pay_to: payTo,
      input_schema: serviceDef.inputSchema,
      output_schema: serviceDef.outputSchema,
      description: serviceDef.description,
    };

    const res = await fetch(`${REGISTRY_URL}/services`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(listing),
    });

    if (res.status === 201) {
      const data = await res.json();
      console.log(`[PASS] Registered: ${data.name} (${data.category}) at ${data.endpoint_url} -> ID ${data.id}`);
      registeredCount++;
    } else {
      const err = await res.text();
      console.error(`[FAIL] Could not register ${listing.name}: ${res.status} ${err}`);
    }
  }

  console.log(`\nRegistry seed complete: ${registeredCount} services registered.`);
}

main().catch((err) => {
  console.error("FATAL: seed script failed:", err);
  process.exit(1);
});
