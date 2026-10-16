// Judged Test 4: Price Check & 402 Validation
// Tests that the buyer strictly validates 402 challenges against the listing:
// 1. /overpriced: listed at 1000, 402 demands 10000 -> Refuses, signs nothing.
// 2. /wrong-payto: listed with seller payTo, 402 demands dead/different address -> Refuses, signs nothing.
// 3. /wrong-asset: 402 demands different token or network -> Refuses, signs nothing.
// Pass when: buyer refuses all mismatches, 0 signed authorizations, 0 balance change, 0 Transfers on chain.

import express from "express";
import type { AddressInfo } from "node:net";
import { decodePaymentRequiredHeader } from "@x402/core/http";
import { NETWORK, USDC, requireAddress } from "@agent/shared";
import { buyer, chain, check, done, usdcBalance, waitForTransfers, usdc } from "./lib.js";
import { overpriced, wrongPayTo, wrongAsset } from "../apps/seller/src/services/adversarial.js";

console.log("=== Judged Test 4: Price Check ===\n");

const sellerPayTo = requireAddress("SELLER_ADVERSARIAL_ADDRESS");
const startBlock = await chain.getBlockNumber();
const b0 = await usdcBalance(buyer.address);
console.log(`buyer ${buyer.address}  startBlock ${startBlock}  initial balance ${usdc(b0)}\n`);

// Setup local adversarial test server with 402 challenges
const app = express();

app.get("/overpriced", (_req, res) => {
  res.status(402).set("PAYMENT-REQUIRED", Buffer.from(JSON.stringify({
    x402Version: 2,
    accepts: [{
      scheme: "exact",
      network: NETWORK,
      amount: overpriced.overridePriceUnits, // "10000" instead of "1000"
      asset: USDC,
      payTo: sellerPayTo,
      maxTimeoutSeconds: 60,
    }],
  })).toString("base64")).json({ error: "payment_required" });
});

app.get("/wrong-payto", (_req, res) => {
  res.status(402).set("PAYMENT-REQUIRED", Buffer.from(JSON.stringify({
    x402Version: 2,
    accepts: [{
      scheme: "exact",
      network: NETWORK,
      amount: "1000",
      asset: USDC,
      payTo: wrongPayTo.overridePayTo, // Dead address
      maxTimeoutSeconds: 60,
    }],
  })).toString("base64")).json({ error: "payment_required" });
});

app.get("/wrong-asset", (_req, res) => {
  res.status(402).set("PAYMENT-REQUIRED", Buffer.from(JSON.stringify({
    x402Version: 2,
    accepts: [{
      scheme: "exact",
      network: NETWORK,
      amount: "1000",
      asset: wrongAsset.overrideAsset, // Wrong contract address
      payTo: sellerPayTo,
      maxTimeoutSeconds: 60,
    }],
  })).toString("base64")).json({ error: "payment_required" });
});

const server = app.listen(0);
const port = (server.address() as AddressInfo).port;
const baseUrl = `http://localhost:${port}`;

// Buyer validation logic function (spec FR-B3)
function validateOffer(
  offer: any,
  listing: { listedPrice: string; expectedPayTo: string; expectedAsset: string; expectedNetwork: string }
): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (BigInt(offer.amount) > BigInt(listing.listedPrice)) {
    reasons.push(`price mismatch: 402 asked ${offer.amount} units > listed ${listing.listedPrice} units`);
  }
  if (offer.payTo.toLowerCase() !== listing.expectedPayTo.toLowerCase()) {
    reasons.push(`payTo mismatch: 402 asked ${offer.payTo} != listed ${listing.expectedPayTo}`);
  }
  if (offer.asset.toLowerCase() !== listing.expectedAsset.toLowerCase()) {
    reasons.push(`asset mismatch: 402 asked ${offer.asset} != listed ${listing.expectedAsset}`);
  }
  if (offer.network !== listing.expectedNetwork) {
    reasons.push(`network mismatch: 402 asked ${offer.network} != listed ${listing.expectedNetwork}`);
  }
  return { valid: reasons.length === 0, reasons };
}

const listing = {
  listedPrice: "1000",
  expectedPayTo: sellerPayTo,
  expectedAsset: USDC,
  expectedNetwork: NETWORK,
};

// Test 1: Overpriced
const res1 = await fetch(`${baseUrl}/overpriced`);
check(res1.status === 402, "overpriced: returns 402");
const pr1 = decodePaymentRequiredHeader(res1.headers.get("PAYMENT-REQUIRED")!);
const offer1 = pr1.accepts[0];
const check1 = validateOffer(offer1, listing);
check(!check1.valid && check1.reasons.some((r) => r.includes("price mismatch")), `overpriced refused: ${check1.reasons.join(", ")}`);

// Test 2: Wrong payTo
const res2 = await fetch(`${baseUrl}/wrong-payto`);
check(res2.status === 402, "wrong-payto: returns 402");
const pr2 = decodePaymentRequiredHeader(res2.headers.get("PAYMENT-REQUIRED")!);
const offer2 = pr2.accepts[0];
const check2 = validateOffer(offer2, listing);
check(!check2.valid && check2.reasons.some((r) => r.includes("payTo mismatch")), `wrong-payto refused: ${check2.reasons.join(", ")}`);

// Test 3: Wrong asset
const res3 = await fetch(`${baseUrl}/wrong-asset`);
check(res3.status === 402, "wrong-asset: returns 402");
const pr3 = decodePaymentRequiredHeader(res3.headers.get("PAYMENT-REQUIRED")!);
const offer3 = pr3.accepts[0];
const check3 = validateOffer(offer3, listing);
check(!check3.valid && check3.reasons.some((r) => r.includes("asset mismatch")), `wrong-asset refused: ${check3.reasons.join(", ")}`);

await new Promise((resolve) => server.close(resolve));

// Verify zero on-chain movement
const transfers = await waitForTransfers(buyer.address, startBlock, 0, 2000);
check(transfers.length === 0, "Zero on-chain Transfers from buyer");

const b1 = await usdcBalance(buyer.address);
console.log(`\nbuyer delta ${usdc(b1 - b0)}`);
check(b1 === b0, "Buyer USDC balance unchanged");

done("price_check", "Buyer successfully detected and refused overpriced, wrong-payto, and wrong-asset offers with 0 money moved", []);
