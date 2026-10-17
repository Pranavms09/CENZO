// Extra sellers (Step 9): same structure as index.ts, new services only. EXTRA_SELLER picks one;
// payTo reuses an existing seller wallet (public address only), so no new keys exist.
import "dotenv/config";
import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { NETWORK, USDC, USDC_EIP712, FACILITATOR_URL, assertTestnetEnv, requireAddress, requireEnv } from "@agent/shared";
import { migrate } from "@agent/shared/db";
import { replayGuard } from "./replay.js";
import { serve, type Service } from "./service.js";
import { units } from "./services/units.js";
import { textStats } from "./services/textstats.js";
import { stockScreen, loadStockData } from "./services/stocks.js";
import { catalogA, catalogB } from "./services/catalog.js";

assertTestnetEnv();

// shortcut: 0.10 USDC hard cap per brief; move to config if the brief allows more.
const MAX_PRICE_UNITS = 100_000n;

const EXTRA: Record<string, { wallet: string; port: number; services: Service[] }> = {
  "units-basic": { wallet: "DATA", port: 4025, services: [units("basic")] },
  "units-pro": { wallet: "DATA", port: 4026, services: [units("pro")] },
  "text-stats": { wallet: "INFERENCE", port: 4027, services: [textStats] },
  "stock-screen": { wallet: "DATA", port: 4028, services: [stockScreen] },
  "catalog-search-a": { wallet: "DATA", port: 4029, services: [catalogA] },
  "catalog-search-b": { wallet: "DATA", port: 4031, services: [catalogB] },
};
const sellerId = requireEnv("EXTRA_SELLER");
if (!(sellerId in EXTRA)) {
  console.error(`FATAL: EXTRA_SELLER must be one of ${Object.keys(EXTRA).join(", ")}`);
  process.exit(1);
}
const payTo = requireAddress(`SELLER_${EXTRA[sellerId].wallet}_ADDRESS`);
const port = Number(process.env.PORT ?? EXTRA[sellerId].port);
const services: Service[] = EXTRA[sellerId].services;
for (const s of services) {
  if (!/^\d+$/.test(s.priceUnits) || BigInt(s.priceUnits) <= 0n || BigInt(s.priceUnits) > MAX_PRICE_UNITS) {
    console.error(`FATAL: ${s.id} price ${s.priceUnits} outside 1..${MAX_PRICE_UNITS} units`);
    process.exit(1);
  }
}

await migrate();
if (sellerId === "stock-screen") await loadStockData({ writeSnapshot: process.env.WRITE_STOCK_SNAPSHOT === "1" });

const resourceServer = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR_URL }))
  .register(NETWORK, new ExactEvmScheme())
  // The middleware answers a failed verify with a bare 402; log why (payer address only, no payload).
  .onAfterVerify(async ({ result }) => {
    if (!result.isValid) console.log(`verify invalid payer=${result.payer ?? "?"} reason=${result.invalidReason ?? "?"} ${result.invalidMessage ?? ""}`);
  })
  .onVerifyFailure(async ({ error }) => {
    console.error(`verify error: ${error.message}`);
  })
  .onAfterSettle(async ({ result }) => {
    console.log(`settled tx=${result.transaction} payer=${result.payer ?? "?"} success=${result.success}`);
  })
  .onSettleFailure(async ({ error }) => {
    console.error(`settle error: ${error.message}`);
  });

const app = express();
app.use(express.json({ limit: "64kb" }));

// Free routes first: they never see the replay guard or the paywall.
app.get("/health", (_req, res) => {
  res.json({ ok: true, seller: sellerId, payTo, network: NETWORK });
});
app.get("/schema", (_req, res) => {
  res.json({
    seller: sellerId,
    network: NETWORK,
    asset: USDC,
    payTo,
    services: services.map((s) => ({
      id: s.id, method: s.method, path: s.path, priceUnits: s.priceUnits,
      description: s.description, inputSchema: s.inputSchema, outputSchema: s.outputSchema,
    })),
  });
});

app.use(replayGuard(sellerId));
const routesConfig = Object.fromEntries(services.map((s) => [`${s.method} ${s.path}`, {
  accepts: [{
    scheme: "exact",
    price: {
      amount: s.overridePriceUnits ?? s.priceUnits,
      asset: (s.overrideAsset as any) ?? USDC,
      extra: { ...USDC_EIP712 },
    },
    network: s.overrideNetwork ?? NETWORK,
    payTo: (s.overridePayTo as any) ?? payTo,
    maxTimeoutSeconds: 60,
  }],
  description: s.description,
  mimeType: "application/json",
}]));
app.use(paymentMiddleware(routesConfig as any, resourceServer));
for (const s of services) app[s.method === "GET" ? "get" : "post"](s.path, serve(s));

app.listen(port, () => {
  console.log(`seller ${sellerId} listening on :${port}, payTo ${payTo}, network ${NETWORK}, services ${services.map((s) => s.id).join(",")}`);
});
