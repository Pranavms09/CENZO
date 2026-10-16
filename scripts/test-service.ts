// Unit test for serve(): every failure mode must produce a status >= 400 (so x402 never settles).
import express from "express";
import type { AddressInfo } from "node:net";
import { serve, ServiceError, type Service } from "../apps/seller/src/service.js";
import { check, done } from "./lib.js";

const base: Omit<Service, "id" | "handler"> = {
  method: "GET", path: "/x", priceUnits: "1", description: "t", timeoutMs: 300,
  inputSchema: { type: "object", properties: { q: { type: "string" } }, additionalProperties: false },
  outputSchema: { type: "object", required: ["ok"], properties: { ok: { const: true } }, additionalProperties: false },
};
const cases: [string, Service["handler"], number, string?][] = [
  ["valid output", async () => ({ ok: true }), 200],
  ["timeout", () => new Promise((r) => setTimeout(() => r({ ok: true }), 2000)), 504, "timeout"],
  ["own output breaks schema", async () => ({ ok: "yes" }), 500, "output_schema_violation"],
  ["extra field in output", async () => ({ ok: true, junk: 1 }), 500, "output_schema_violation"],
  ["upstream throws", async () => { throw new Error("boom"); }, 502, "upstream_failed"],
  ["explicit service error", async () => { throw new ServiceError(422, "nope", "x"); }, 422, "nope"],
];

const app = express();
cases.forEach(([, handler], i) => app.get(`/c${i}`, serve({ ...base, id: `c${i}`, handler })));
const server = app.listen(0);
const port = (server.address() as AddressInfo).port;

for (const [i, [name, , status, code]] of cases.entries()) {
  const r = await fetch(`http://localhost:${port}/c${i}`);
  const j = (await r.json()) as { error?: string };
  check(r.status === status && (!code || j.error === code), `${name}: ${r.status} ${j.error ?? ""}`);
}
const bad = await fetch(`http://localhost:${port}/c0?unknown=1`);
check(bad.status === 400, `bad input: ${bad.status}`);
await new Promise((resolve) => server.close(resolve));
done();
