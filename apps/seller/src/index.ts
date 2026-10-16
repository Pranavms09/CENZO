import "dotenv/config";
import express from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { NETWORK, USDC, USDC_EIP712, FACILITATOR_URL, assertTestnetEnv, requireAddress, requireEnv } from "@agent/shared";

assertTestnetEnv();

const SELLER_IDS = ["data", "inference", "scraping", "adversarial"];
const sellerId = requireEnv("SELLER_ID");
if (!SELLER_IDS.includes(sellerId)) {
  console.error(`FATAL: SELLER_ID must be one of ${SELLER_IDS.join(", ")}`);
  process.exit(1);
}
// Only the public address is needed: the seller receives, the facilitator submits.
const payTo = requireAddress(`SELLER_${sellerId.toUpperCase()}_ADDRESS`);
const port = Number(process.env.PORT ?? 4021);

const resourceServer = new x402ResourceServer(new HTTPFacilitatorClient({ url: FACILITATOR_URL }))
  .register(NETWORK, new ExactEvmScheme());

const app = express();

app.get("/health", (_req, res) => {
  res.json({ ok: true, seller: sellerId, payTo, network: NETWORK });
});

app.use(
  paymentMiddleware(
    {
      "GET /ping": {
        accepts: [{
          scheme: "exact",
          price: { amount: "1000", asset: USDC, extra: { ...USDC_EIP712 } },
          network: NETWORK,
          payTo,
          maxTimeoutSeconds: 60,
        }],
        description: "Paid ping",
        mimeType: "application/json",
      },
    },
    resourceServer,
  ),
);

app.get("/ping", (_req, res) => {
  res.json({ pong: true, seller: sellerId, at: new Date().toISOString() });
});

app.listen(port, () => {
  console.log(`seller ${sellerId} listening on :${port}, payTo ${payTo}, network ${NETWORK}`);
});
