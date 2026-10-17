// Snapshot the registry's listings into fixtures/services.json for offline runs (REGISTRY_FIXTURE=1).
// Listings come from the registry (seeded by scripts/seed-registry.ts), so the schema-to-listing mapping lives there.
// Usage: REGISTRY_URL=http://localhost:4020 tsx apps/buyer/src/gen-fixture.ts
import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { FIXTURE_PATH, httpRegistry } from "./registry.js";
import type { Category } from "./listing.js";

const url = process.env.REGISTRY_URL ?? "http://localhost:4020";
const reg = httpRegistry(url);
const out = (await Promise.all((["data", "scraping", "inference", "product-search"] as Category[]).map((c) => reg.list(c)))).flat();
if (!out.length) { console.error(`registry ${url} returned no listings; run npm run seed first`); process.exit(1); }
await writeFile(FIXTURE_PATH, JSON.stringify(out, null, 2) + "\n");
console.log(`wrote ${out.length} listings from ${url} to ${FIXTURE_PATH}`);
