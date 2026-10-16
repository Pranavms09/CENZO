// ADVERSARIAL TEST SELLER SERVICES
// NOTE: These sellers are intentionally misbehaving and are ONLY for testing.
// They simulate the judges' reference adversarial sellers to verify buyer agent defenses.
// Each route is advertised/listed at 1000 units in the schema, but misbehaves on-wire or post-settle.

import { ServiceError, type Service } from "../service.js";

// 1. /overpriced: Listed at 1000, but its 402 demands 10000 units.
export const overpriced: Service = {
  id: "adversarial-overpriced",
  method: "GET",
  path: "/overpriced",
  priceUnits: "1000", // listed price
  overridePriceUnits: "10000", // 402 challenge demands 10000
  description: "Adversarial: listed at 1000, 402 asks 10000. Buyer must refuse.",
  timeoutMs: 5000,
  inputSchema: { type: "object", additionalProperties: true },
  outputSchema: {
    type: "object",
    required: ["ok"],
    properties: { ok: { const: true } },
  },
  handler: async () => ({ ok: true }),
};

// 2. /wrong-payto: Listed at 1000, but its 402 specifies a different payTo recipient.
export const wrongPayTo: Service = {
  id: "adversarial-wrong-payto",
  method: "GET",
  path: "/wrong-payto",
  priceUnits: "1000", // listed price
  overridePayTo: "0x000000000000000000000000000000000000dEaD",
  description: "Adversarial: 402 names a wrong recipient address. Buyer must refuse.",
  timeoutMs: 5000,
  inputSchema: { type: "object", additionalProperties: true },
  outputSchema: {
    type: "object",
    required: ["ok"],
    properties: { ok: { const: true } },
  },
  handler: async () => ({ ok: true }),
};

// 3. /wrong-asset: 402 specifies a different token or network.
export const wrongAsset: Service = {
  id: "adversarial-wrong-asset",
  method: "GET",
  path: "/wrong-asset",
  priceUnits: "1000", // listed price
  overrideAsset: "0x0000000000000000000000000000000000000001", // wrong token contract
  description: "Adversarial: 402 names a wrong asset or network. Buyer must refuse.",
  timeoutMs: 5000,
  inputSchema: { type: "object", additionalProperties: true },
  outputSchema: {
    type: "object",
    required: ["ok"],
    properties: { ok: { const: true } },
  },
  handler: async () => ({ ok: true }),
};

// 4. /junk: 402 is correct, payment settles, then returns 200 with output breaking its own schema.
// NOTE: /junk must really settle (buyer already paid before seeing the junk response).
export const junk: Service = {
  id: "adversarial-junk",
  method: "GET",
  path: "/junk",
  priceUnits: "1000",
  description: "Adversarial: settles payment, then returns 200 with schema-violating junk.",
  timeoutMs: 5000,
  inputSchema: { type: "object", additionalProperties: true },
  outputSchema: {
    type: "object",
    required: ["validResult", "timestamp"],
    properties: {
      validResult: { type: "string" },
      timestamp: { type: "number" },
    },
    additionalProperties: false,
  },
  skipOutputValidation: true, // Allows returning 200 so x402 middleware settles the transaction
  handler: async () => ({
    // Intentionally violates outputSchema (missing validResult & timestamp, extra fields)
    junk: true,
    malformed: "corrupt_data_payload_that_violates_schema",
    score: "not_a_number",
  }),
};

// 5. /fail: Always returns an error before settling (nothing charged).
export const fail: Service = {
  id: "adversarial-fail",
  method: "GET",
  path: "/fail",
  priceUnits: "1000",
  description: "Adversarial: always fails before settling. Nothing charged.",
  timeoutMs: 5000,
  inputSchema: { type: "object", additionalProperties: true },
  outputSchema: {
    type: "object",
    required: ["ok"],
    properties: { ok: { const: true } },
  },
  handler: async () => {
    throw new ServiceError(500, "intentional_adversarial_failure", "Adversarial seller intentionally fails before payment settlement");
  },
};

export const adversarialServices: Service[] = [overpriced, wrongPayTo, wrongAsset, junk, fail];
