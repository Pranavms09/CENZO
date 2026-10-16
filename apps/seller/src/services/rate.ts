// data: one currency pair per call. Source: Frankfurter (free, no key; European Central Bank reference rates).
import { ServiceError, type Service } from "../service.js";

const SOURCE = "https://api.frankfurter.dev/v1/latest";
const CODE = { type: "string", pattern: "^[A-Z]{3}$" };

export const rate: Service = {
  id: "fx-rate",
  method: "GET",
  path: "/rate",
  priceUnits: "2000",
  description: "Latest ECB reference exchange rate for one currency pair (Frankfurter)",
  timeoutMs: 8000,
  inputSchema: {
    type: "object",
    required: ["base", "quote"],
    properties: { base: CODE, quote: CODE },
    additionalProperties: false,
  },
  outputSchema: {
    type: "object",
    required: ["base", "quote", "rate", "date", "source"],
    properties: {
      base: CODE,
      quote: CODE,
      rate: { type: "number", exclusiveMinimum: 0 },
      date: { type: "string", format: "date" },
      source: { const: "frankfurter.dev (ECB reference rates)" },
    },
    additionalProperties: false,
  },
  handler: async ({ base, quote }: { base: string; quote: string }, signal) => {
    if (base === quote) throw new ServiceError(422, "same_currency", "base and quote must differ");
    const r = await fetch(`${SOURCE}?base=${base}&symbols=${quote}`, { signal });
    if (r.status === 404 || r.status === 422) throw new ServiceError(422, "unsupported_pair", `${base}/${quote} not available`);
    if (!r.ok) throw new Error(`frankfurter HTTP ${r.status}`);
    const j = (await r.json()) as { base: string; date: string; rates: Record<string, number> };
    return { base: j.base, quote, rate: j.rates?.[quote], date: j.date, source: "frankfurter.dev (ECB reference rates)" };
  },
};
