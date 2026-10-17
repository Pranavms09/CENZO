// Registers the Step 9 extra sellers (apps/seller/src/extra.ts) through the registry's own POST /services,
// reading each seller's free GET /schema. Adds rows only; existing services are untouched.
import "dotenv/config";

const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://localhost:4020";
const SELLERS = [
  { url: "http://localhost:4025", category: "data" },
  { url: "http://localhost:4026", category: "data" },
  { url: "http://localhost:4027", category: "inference" },
  { url: "http://localhost:4028", category: "data" },
  { url: "http://localhost:4029", category: "product-search" },
  { url: "http://localhost:4031", category: "product-search" },
] as const;

for (const s of SELLERS) {
  const schema = await (await fetch(`${s.url}/schema`, { signal: AbortSignal.timeout(3000) })).json();
  for (const svc of schema.services) {
    const body = {
      name: svc.id, category: s.category, endpoint_url: `${s.url}${svc.path}`, method: svc.method,
      price_units: svc.priceUnits, asset: schema.asset, network: schema.network, pay_to: schema.payTo,
      input_schema: svc.inputSchema, output_schema: svc.outputSchema, description: svc.description,
    };
    const r = await fetch(`${REGISTRY_URL}/services`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    console.log(`${svc.id} (${s.category}, ${svc.priceUnits} units) -> HTTP ${r.status} ${(await r.text()).slice(0, 160)}`);
  }
}
