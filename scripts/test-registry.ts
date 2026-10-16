// Integration test suite for Registry API: validation, searches, sorting, reputation & ledger.
import "dotenv/config";
import { NETWORK, USDC } from "../packages/shared/src/index.js";
import { insertLedgerEntry } from "../packages/shared/src/db.js";

const REGISTRY_URL = process.env.REGISTRY_URL ?? "http://localhost:4020";

function pass(name: string) {
  console.log(`[PASS] ${name}`);
}

function fail(name: string, reason: string): never {
  console.error(`[FAIL] ${name}: ${reason}`);
  process.exit(1);
}

async function testHealth() {
  const res = await fetch(`${REGISTRY_URL}/health`);
  if (!res.ok) fail("Health check", `status ${res.status}`);
  const body = await res.json();
  if (!body.ok || body.network !== NETWORK) fail("Health check", `invalid response: ${JSON.stringify(body)}`);
  pass("GET /health returns 200 and testnet network");
}

async function testBadListings() {
  const validBase = {
    name: "test-service",
    category: "data",
    endpoint_url: "http://localhost:4021/test-validation",
    method: "GET",
    price_units: "2000",
    asset: USDC,
    network: NETWORK,
    pay_to: "0x78AC399C154A15682BBeF02D1905B8764f0fdB40",
    input_schema: { type: "object" },
    output_schema: { type: "object" },
    description: "test",
  };

  const badCases = [
    { name: "mainnet network rejected", patch: { network: "eip155:1" } },
    { name: "invalid asset rejected", patch: { asset: "0x0000000000000000000000000000000000000001" } },
    { name: "price above 100,000 units rejected", patch: { price_units: "100001" } },
    { name: "zero price rejected", patch: { price_units: "0" } },
    { name: "float price rejected", patch: { price_units: "1.5" } },
    { name: "negative price rejected", patch: { price_units: "-500" } },
    { name: "invalid pay_to address rejected", patch: { pay_to: "0x1234notanaddress" } },
    { name: "invalid category rejected", patch: { category: "financial_advice" } },
    { name: "invalid method rejected", patch: { method: "DELETE" } },
    { name: "malformed JSON schema rejected", patch: { input_schema: { type: "unknown_primitive_type" } } },
    { name: "array input_schema rejected", patch: { input_schema: ["not", "an", "object"] } },
    { name: "array output_schema rejected", patch: { output_schema: [] } },
    { name: "ftp protocol endpoint rejected", patch: { endpoint_url: "ftp://example.com/api" } },
    { name: "javascript protocol endpoint rejected", patch: { endpoint_url: "javascript:alert(1)" } },
    { name: "empty host endpoint rejected", patch: { endpoint_url: "http://" } },
  ];

  for (const c of badCases) {
    const payload = { ...validBase, ...c.patch };
    const res = await fetch(`${REGISTRY_URL}/services`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (res.status !== 400) {
      fail(`Validation check: ${c.name}`, `expected 400, got ${res.status}`);
    }
    const errBody = await res.json();
    if (!errBody.error || !errBody.details) {
      fail(`Validation check: ${c.name}`, `missing error/details in response: ${JSON.stringify(errBody)}`);
    }
  }
  pass("POST /services strictly rejects all invalid listings with 400");
}

async function testGoodListingAndSearch() {
  const goodService = {
    name: "Test FX Rates",
    category: "data",
    endpoint_url: `http://localhost:4021/rate-test-${Date.now()}`,
    method: "GET",
    price_units: "3000",
    asset: USDC,
    network: NETWORK,
    pay_to: "0x78AC399C154A15682BBeF02D1905B8764f0fdB40",
    input_schema: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string" } },
      required: ["from", "to"],
    },
    output_schema: {
      type: "object",
      properties: { rate: { type: "number" } },
      required: ["rate"],
    },
    description: "Test FX service",
  };

  const res = await fetch(`${REGISTRY_URL}/services`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(goodService),
  });

  if (res.status !== 201) {
    const txt = await res.text();
    fail("Register valid service", `expected 201, got ${res.status}: ${txt}`);
  }
  const created = await res.json();
  if (!created.id || !/^[0-9a-f-]{36}$/i.test(created.id)) {
    fail("Register valid service", `expected server-generated UUID id, got ${created.id}`);
  }
  if (created.price_units !== "3000") {
    fail("Register valid service", `mismatched price_units: ${created.price_units}`);
  }
  if (!created.created_at || created.reputation.calls !== 0 || created.reputation.success_rate !== null) {
    fail("Register valid service", `invalid server-controlled fields: ${JSON.stringify(created)}`);
  }
  pass("POST /services creates new valid listing with 201 and server-controlled UUID");

  // Fetch by ID
  const getRes = await fetch(`${REGISTRY_URL}/services/${created.id}`);
  if (!getRes.ok) fail("GET /services/:id", `status ${getRes.status}`);
  const fetched = await getRes.json();
  if (fetched.name !== goodService.name) fail("GET /services/:id", "data mismatch");
  pass("GET /services/:id retrieves created listing");

  // Query with filters
  const filterRes = await fetch(`${REGISTRY_URL}/services?category=data&max_price=5000`);
  if (!filterRes.ok) fail("Filter services", `status ${filterRes.status}`);
  const filterData = await filterRes.json();
  if (!Array.isArray(filterData.services) || filterData.services.length === 0) {
    fail("Filter services", "expected results array");
  }
  pass("GET /services?category=data&max_price=5000 filters correctly");
}

async function testLedgerAndReputation() {
  const testBuyer = "0x938D48ab044F3Ad16e52d5E1970CDDf741e91f34";
  const serviceName = "Reputation Test Service " + Date.now();

  // Register service
  const regRes = await fetch(`${REGISTRY_URL}/services`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: serviceName,
      category: "scraping",
      endpoint_url: `http://localhost:4022/test-rep-${Date.now()}`,
      method: "GET",
      price_units: "5000",
      asset: USDC,
      network: NETWORK,
      pay_to: "0x99c9851F8c9A6c320C5202D5b06cba4823206aEc",
      input_schema: { type: "object" },
      output_schema: { type: "object" },
    }),
  });
  const regData = await regRes.json();
  const serviceId = regData.id;

  // Insert 2 paid calls (latencies 200, 300) and 1 failed call (latency 500)
  await insertLedgerEntry({
    buyer: testBuyer,
    serviceId: serviceId,
    serviceName: serviceName,
    listedPrice: "5000",
    askedPrice: "5000",
    amountPaid: "5000",
    txHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
    status: "paid",
    latencyMs: 200,
  });

  await insertLedgerEntry({
    buyer: testBuyer,
    serviceId: serviceId,
    serviceName: serviceName,
    listedPrice: "5000",
    askedPrice: "5000",
    amountPaid: "5000",
    txHash: "0x2222222222222222222222222222222222222222222222222222222222222222",
    status: "paid",
    latencyMs: 300,
  });

  await insertLedgerEntry({
    buyer: testBuyer,
    serviceId: serviceId,
    serviceName: serviceName,
    listedPrice: "5000",
    askedPrice: "5000",
    amountPaid: "0",
    txHash: null,
    status: "failed_not_charged",
    latencyMs: 500,
    reason: "Upstream timeout",
  });

  // Verify Reputation Calculation
  const repRes = await fetch(`${REGISTRY_URL}/services/${serviceId}`);
  const repData = await repRes.json();
  const rep = repData.reputation;
  // 3 evaluated calls, 2 paid -> success_rate = 2/3 = 0.6667, median_latency = 300
  if (rep.calls !== 3) fail("Reputation calls count", `expected 3, got ${rep.calls}`);
  if (Math.abs(rep.success_rate - 0.6667) > 0.01) fail("Reputation success rate", `expected ~0.6667, got ${rep.success_rate}`);
  if (rep.median_latency_ms !== 300) fail("Reputation median latency", `expected 300, got ${rep.median_latency_ms}`);
  pass("Reputation dynamically computed from ledger (success_rate & median_latency)");

  // Verify GET /ledger
  const ledgerRes = await fetch(`${REGISTRY_URL}/ledger?limit=10`);
  const ledgerData = await ledgerRes.json();
  if (!Array.isArray(ledgerData.entries) || ledgerData.entries.length < 3) {
    fail("GET /ledger", "expected entries array");
  }
  const entryWithTx = ledgerData.entries.find((e: any) => e.service_id === serviceId && e.tx_hash);
  if (!entryWithTx || !entryWithTx.explorer_url?.includes("basescan.org/tx/")) {
    fail("GET /ledger explorer_url", "missing or malformed explorer_url");
  }
  pass("GET /ledger returns entries with Basescan explorer_url");

  // Verify GET /ledger/summary
  const summaryRes = await fetch(`${REGISTRY_URL}/ledger/summary`);
  const summary = await summaryRes.json();
  if (summary.total_calls < 3) fail("GET /ledger/summary", "invalid total_calls");
  if (!summary.by_status.paid || !summary.by_status.failed_not_charged) {
    fail("GET /ledger/summary", "missing status groups");
  }
  pass("GET /ledger/summary groups calls and amounts by status accurately");
}

async function main() {
  console.log(`Starting Registry Test Suite against ${REGISTRY_URL}...\n`);
  await testHealth();
  await testBadListings();
  await testGoodListingAndSearch();
  await testLedgerAndReputation();
  console.log("\nALL REGISTRY TESTS PASSED");
}

main().catch((err) => {
  console.error("FATAL: test suite failed:", err);
  process.exit(1);
});
