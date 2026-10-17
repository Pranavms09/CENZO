// Step 11 unit test: plan comparison against stub sellers. No DB, no chain, no payment.
// Run: npx tsx apps/buyer/src/test/compare.ts
import { x402Client, x402HTTPClient } from "@x402/fetch";
import { compareSteps, reliabilityOf } from "../compare.js";
import { planSteps } from "../generic.js";
import type { Registry } from "../registry.js";
import { paidSeen, startStub, stubListing } from "./stubs.js";

let failures = 0;
const check = (ok: boolean, label: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${label}`); if (!ok) failures++; };

const PORT = 4791;
const server = await startStub(PORT);
const http = new x402HTTPClient(new x402Client());
const decode = (h: (n: string) => string | null, b: unknown) => http.getPaymentRequiredResponse(h, b);
// otherpayto is the cheapest, so rank() alone would put it first; the probe must exclude it.
const listings = [stubListing(PORT, "good", { price_units: "1000" }), stubListing(PORT, "otherpayto", { price_units: "500" }), stubListing(PORT, "overpriced")];
const registry: Registry = { list: async (c) => (c === "scraping" ? listings : []) };
const input = { page: "1" };

try {
  const plan = await planSteps([{ capability: "scraping", input }], registry);
  check(plan[0].predicted === "stub otherpayto", `rank() alone predicts the cheaper bad seller (${plan[0].predicted})`);
  const [step] = await compareSteps(plan, [input], { decode, history: async () => new Map() });
  const by = Object.fromEntries(step.candidates.map((c) => [c.name, c]));
  console.log(JSON.stringify(step.candidates.map((c) => ({ name: c.name, verdict: c.verdict, reason: c.reason, checks: c.probe.checks })), null, 2));
  check(by["stub otherpayto"].verdict === "excluded" && by["stub otherpayto"].reason === "pay_to differs from listing", "fake seller with a different payTo: excluded: pay_to differs from listing");
  check(by["stub overpriced"].verdict === "excluded" && by["stub overpriced"].reason === "price differs from listing", "overpriced challenge: excluded: price differs from listing");
  check(by["stub good"].verdict === "pick" && step.pick === "stub good", "matching seller is the pick");
  check(Object.values(by["stub good"].probe.checks).every(Boolean), "pick passes all 4 checks");
  check(paidSeen.length === 0, "no paid request reached any stub (no payment-signature sent)");
  const r = reliabilityOf(2, 0, 0, 0, 900);
  check(r.n === 2 && r.median_latency_ms === null && r.success_rate === 1, "median latency is null when n < 3");
} finally {
  server.close();
}
if (failures) { console.error(`${failures} failure(s)`); process.exit(1); }
console.log("all compare checks passed");
process.exit(0);
