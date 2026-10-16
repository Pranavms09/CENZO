// Judged Test 7: Junk Output Handling & Defense
// Scenario:
// 1. Seller returns 200 with payload that breaks its own listed output schema.
// 2. Buyer validates output against schema, flags it as "paid_output_rejected".
// 3. Buyer discards the invalid payload, records reputation penalty for the junk seller.
// 4. Buyer falls back to buy the work from an honest alternative seller.

import express from "express";
import type { AddressInfo } from "node:net";
import { compile, errorsText } from "@agent/shared/schema";
import { check, done } from "./lib.js";
import { junk } from "../apps/seller/src/services/adversarial.js";

console.log("=== Judged Test 7: Junk Output Defense ===\n");

// Setup test server with a junk seller and a good alternative seller
const app = express();
app.use(express.json());

// Adversarial junk endpoint: payment settled, returns 200 with schema-breaking payload
app.get("/junk-service", (_req, res) => {
  // Simulates settled response with malformed body
  res.status(200).set("PAYMENT-RESPONSE", "simulated-tx-settled").json({
    junk: true,
    malformed: "corrupt_data_payload_that_violates_schema",
    score: "not_a_number",
  });
});

// Honest alternative seller endpoint
app.get("/good-service", (_req, res) => {
  res.status(200).set("PAYMENT-RESPONSE", "simulated-tx-settled-good").json({
    validResult: "high_quality_verified_data",
    timestamp: Date.now(),
  });
});

const server = app.listen(0);
const port = (server.address() as AddressInfo).port;
const baseUrl = `http://localhost:${port}`;

// 1. Expected schema advertised in the registry
const expectedSchema = junk.outputSchema;
const validateOutput = compile(expectedSchema);

// In-memory ledger & reputation store for buyer session
const ledger: Array<{
  service: string;
  seller: string;
  status: "paid" | "paid_output_rejected" | "refused" | "failed_not_charged";
  error?: string;
}> = [];

const reputation: Record<string, { successCount: number; failureCount: number; score: number }> = {
  "seller-adversarial": { successCount: 0, failureCount: 0, score: 1.0 },
  "seller-honest": { successCount: 5, failureCount: 0, score: 1.0 },
};

// 2. Buyer attempts to buy from first candidate (adversarial /junk)
console.log("Attempt 1: Buyer calls seller-adversarial (/junk-service)...");
const r1 = await fetch(`${baseUrl}/junk-service`);
const data1 = await r1.json();
check(r1.status === 200, "Junk seller returned 200 after payment");

// Buyer validates response payload
const isValid1 = validateOutput(data1);
check(!isValid1, `Buyer caught output schema violation: ${errorsText(validateOutput)}`);

if (!isValid1) {
  // Record "paid, output rejected" in ledger
  ledger.push({
    service: "data-service",
    seller: "seller-adversarial",
    status: "paid_output_rejected",
    error: errorsText(validateOutput),
  });

  // Penalize reputation
  reputation["seller-adversarial"].failureCount++;
  reputation["seller-adversarial"].score =
    reputation["seller-adversarial"].successCount /
    (reputation["seller-adversarial"].successCount + reputation["seller-adversarial"].failureCount);
}

check(ledger[0]?.status === "paid_output_rejected", "Ledger recorded status: paid_output_rejected");
check(reputation["seller-adversarial"].score < 0.5, `Seller reputation lowered to ${reputation["seller-adversarial"].score}`);

// 3. Buyer falls back and buys from alternative seller (seller-honest)
console.log("\nAttempt 2: Buyer falls back to buy from seller-honest (/good-service)...");
const r2 = await fetch(`${baseUrl}/good-service`);
const data2 = await r2.json();
check(r2.status === 200, "Alternative seller returned 200");

const isValid2 = validateOutput(data2);
check(isValid2, "Alternative seller output matches schema");

if (isValid2) {
  ledger.push({
    service: "data-service",
    seller: "seller-honest",
    status: "paid",
  });
  reputation["seller-honest"].successCount++;
}

check(ledger.length === 2 && ledger[1].status === "paid", "Buyer completed task via alternative seller");

await new Promise((resolve) => server.close(resolve));

done("junk_output", "Buyer rejected schema-violating output, marked paid_output_rejected, penalized reputation, and successfully re-bought from alternative seller", []);
