import "dotenv/config";
import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { NETWORK, USDC, USDC_EIP712, FACILITATOR_URL, assertTestnetEnv, requireAddress, requireEnv } from "@agent/shared";
import { migrate } from "@agent/shared/db";
import { replayGuard } from "./replay.js";
import { serve, type Service } from "./service.js";
import { ping } from "./services/ping.js";

assertTestnetEnv();

// shortcut: 0.10 USDC hard cap per brief; move to config if the brief allows more.
const MAX_PRICE_UNITS = 100_000n;

const SELLER_IDS = ["data", "inference", "scraping", "adversarial"];
const sellerId = requireEnv("SELLER_ID");
if (!SELLER_IDS.includes(sellerId)) {
  console.error(`FATAL: SELLER_ID must be one of ${SELLER_IDS.join(", ")}`);
  process.exit(1);
}
// Only the public address is needed: the seller receives, the facilitator submits.
const payTo = requireAddress(`SELLER_${sellerId.toUpperCase()}_ADDRESS`);
const port = Number(process.env.PORT ?? 4021);

const services: Service[] = [ping(sellerId)];
for (const s of services) {
  if (!/^\d+$/.test(s.priceUnits) || BigInt(s.priceUnits) <= 0n || BigInt(s.priceUnits) > MAX_PRICE_UNITS) {
    console.error(`FATAL: ${s.id} price ${s.priceUnits} outside 1..${MAX_PRICE_UNITS} units`);
    process.exit(1);
  }
}

await migrate();

const resourceServer = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR_URL }))
  .register(NETWORK, new ExactEvmScheme());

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
app.use(
  paymentMiddleware(
    Object.fromEntries(services.map((s) => [`${s.method} ${s.path}`, {
      accepts: [{
        scheme: "exact",
        price: { amount: s.priceUnits, asset: USDC, extra: { ...USDC_EIP712 } },
        network: NETWORK,
        payTo,
        maxTimeoutSeconds: 60,
      }],
      description: s.description,
      mimeType: "application/json",
    }])),
    resourceServer,
  ),
);
for (const s of services) app[s.method === "GET" ? "get" : "post"](s.path, serve(s));

app.listen(port, () => {
  console.log(`seller ${sellerId} listening on :${port}, payTo ${payTo}, network ${NETWORK}, services ${services.map((s) => s.id).join(",")}`);
});
