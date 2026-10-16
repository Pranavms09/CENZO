// Build fixtures/services.json (registry listing shape) from each running local seller's GET /schema.
// Usage: tsx apps/buyer/src/gen-fixture.ts [http://localhost:4021 http://localhost:4022 ...]
import { writeFile } from "node:fs/promises";
import { FIXTURE_PATH } from "./registry.js";
import type { Category, Listing } from "./listing.js";

const urls = process.argv.slice(2).length ? process.argv.slice(2) : ["http://localhost:4021", "http://localhost:4022", "http://localhost:4023"];
const CATEGORY: Record<string, Category> = { data: "data", scraping: "scraping", inference: "inference" };
const out: Listing[] = [];
for (const base of urls) {
  const s = (await (await fetch(`${base}/schema`)).json()) as {
    seller: string; network: string; asset: string; payTo: string;
    services: { id: string; method: "GET" | "POST"; path: string; priceUnits: string; description: string; inputSchema: object; outputSchema: object }[];
  };
  for (const svc of s.services) {
    if (svc.id === "ping" || !CATEGORY[s.seller]) continue;
    out.push({
      id: `${s.seller}-${svc.id}`, name: svc.id, category: CATEGORY[s.seller], endpoint_url: `${base}${svc.path}`,
      method: svc.method, price_units: svc.priceUnits, network: s.network, asset: s.asset, pay_to: s.payTo,
      input_schema: svc.inputSchema as Listing["input_schema"], output_schema: svc.outputSchema as Listing["output_schema"],
      description: svc.description, created_at: new Date().toISOString(), reputation: { calls: 0, success_rate: null, median_latency_ms: null },
    });
  }
}
await writeFile(FIXTURE_PATH, JSON.stringify(out, null, 2) + "\n");
console.log(`wrote ${out.length} listings to ${FIXTURE_PATH}`);
