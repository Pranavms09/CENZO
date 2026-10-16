import type { Service } from "../service.js";

export const ping = (sellerId: string): Service => ({
  id: "ping",
  method: "GET",
  path: "/ping",
  priceUnits: "1000",
  description: "Paid connectivity check",
  timeoutMs: 5000,
  inputSchema: {
    type: "object",
    properties: { echo: { type: "string", maxLength: 64 } },
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    required: ["pong", "seller", "at"],
    properties: {
      pong: { const: true },
      seller: { type: "string" },
      echo: { type: "string" },
      at: { type: "string", format: "date-time" },
    },
    additionalProperties: false,
  },
  handler: async (input: { echo?: string }) => ({
    pong: true,
    seller: sellerId,
    ...(input.echo ? { echo: input.echo } : {}),
    at: new Date().toISOString(),
  }),
});
