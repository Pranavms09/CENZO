// Stub x402 sellers for buyer tests. No facilitator, no chain: the stub decides what the paid call returns.
import express from "express";
import type { Server } from "node:http";
import { encodePaymentRequiredHeader, encodePaymentResponseHeader } from "@x402/core/http";
import { NETWORK, USDC, USDC_EIP712 } from "@agent/shared";
import type { Listing } from "../listing.js";

export const PAY_TO = "0x00000000000000000000000000000000000000a1";
/** Each stub seller has its own wallet (strikes are keyed by pay_to). */
export const payToFor = (name: string) => "0x" + Buffer.from(name.padEnd(20, "_").slice(0, 20)).toString("hex");
export const OTHER = "0x00000000000000000000000000000000000000b2";
export const FAKE_TX = "0x" + "ab".repeat(32);

const OUT = { type: "object", required: ["ok"], properties: { ok: { const: true } }, additionalProperties: false };
const IN = { type: "object", required: ["page"], properties: { page: { type: "string", pattern: "^[0-9]+$" } }, additionalProperties: false };

type Offer = Partial<{ scheme: string; network: string; asset: string; amount: string; payTo: string; maxTimeoutSeconds: number }>;
type Behaviour = {
  offer?: Offer; // overrides on the 402 offer
  version?: number;
  resourceHost?: string;
  redirect?: boolean;
  paid: "ok" | "junk" | "error500" | "fac402" | "hang" | "charged500" | "nobooks" | "books";
};

export const BEHAVIOURS: Record<string, Behaviour> = {
  good: { paid: "ok" },
  good2: { paid: "ok" },
  overpriced: { offer: { amount: "10000" }, paid: "ok" },
  otherpayto: { offer: { payTo: OTHER }, paid: "ok" },
  otherasset: { offer: { asset: "0x" + "cd".repeat(20) }, paid: "ok" },
  othernetwork: { offer: { network: "eip155:8453" }, paid: "ok" },
  nomatch: { offer: { scheme: "upto" }, paid: "ok" },
  longtimeout: { offer: { maxTimeoutSeconds: 3600 }, paid: "ok" },
  v1: { version: 1, paid: "ok" },
  otherhost: { resourceHost: "evil.example", paid: "ok" },
  redirect: { redirect: true, paid: "ok" },
  junk: { paid: "junk" },
  error500: { paid: "error500" },
  fac402: { paid: "fac402" },
  charged500: { paid: "charged500" },
  nobooks: { paid: "nobooks" },
  books: { paid: "books" },
};

export const paidSeen: string[] = [];

export function startStub(port: number): Promise<Server> {
  const app = express();
  app.get("/:name", (req, res) => {
    const b = BEHAVIOURS[req.params.name];
    if (!b) return res.status(404).end();
    if (b.redirect) return res.redirect(302, "http://127.0.0.1:1/elsewhere");
    const sig = req.header("payment-signature");
    if (!sig) {
      const pr = {
        x402Version: b.version ?? 2,
        resource: { url: `http://${b.resourceHost ?? req.get("host")}${req.originalUrl}`, description: "stub", mimeType: "application/json" },
        accepts: [{
          scheme: "exact", network: NETWORK, asset: USDC, amount: "1000", payTo: payToFor(req.params.name), maxTimeoutSeconds: 60,
          extra: { ...USDC_EIP712 }, ...b.offer,
        }],
      };
      res.setHeader("PAYMENT-REQUIRED", encodePaymentRequiredHeader(pr as never));
      return res.status(402).json({});
    }
    paidSeen.push(req.params.name);
    const settled = () =>
      res.setHeader("PAYMENT-RESPONSE", encodePaymentResponseHeader({ success: true, transaction: FAKE_TX, network: NETWORK, payer: "0x" } as never));
    switch (b.paid) {
      case "ok": settled(); return res.json({ ok: true });
      case "junk": settled(); return res.json({ ok: "lol", extra: 1 });
      case "charged500": settled(); return res.status(500).json({ error: "boom" });
      case "error500": return res.status(500).json({ error: "boom", charged: false });
      case "fac402": return res.status(402).json({ error: "settle failed" });
      case "nobooks": settled(); return res.json({ page: 1, items: [] }); // schema-valid for a loose schema, but no books
      case "books": settled(); return res.json({ page: 1, books: [{ title: "A Book", price: { currency: "GBP", amount: "12.50" }, rating: 5 }] });
      case "hang": return;
    }
  });
  return new Promise((r) => { const s = app.listen(port, "127.0.0.1", () => r(s)); });
}

export function stubListing(port: number, name: string, over: Partial<Listing> = {}): Listing {
  return {
    id: `stub-${name}`, name: `stub ${name}`, category: "scraping",
    endpoint_url: `http://127.0.0.1:${port}/${name}`, method: "GET", price_units: "1000",
    network: NETWORK, asset: USDC, pay_to: payToFor(name), input_schema: IN, output_schema: OUT, ...over,
  };
}
