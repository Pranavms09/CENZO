// Phase 0: inspect the 402, check it against what we expect, then pay once and print the tx.
import "dotenv/config";
import { x402Client, wrapFetchWithPayment, decodePaymentResponseHeader } from "@x402/fetch";
import { decodePaymentRequiredHeader } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { privateKeyToAccount } from "viem/accounts";
import { NETWORK, USDC, EXPLORER_TX, assertTestnetEnv, requireAddress, requireEnv, type Hex } from "@agent/shared";

assertTestnetEnv();

const EXPECTED_AMOUNT = "1000";
const url = `${process.env.SELLER_URL ?? "http://localhost:4021"}/ping`;
const expectedPayTo = requireAddress("SELLER_DATA_ADDRESS");

// 1. Unpaid call: decode PAYMENT-REQUIRED.
const unpaid = await fetch(url);
const prHeader = unpaid.headers.get("PAYMENT-REQUIRED");
if (unpaid.status !== 402 || !prHeader) {
  console.error(`expected 402 with PAYMENT-REQUIRED, got ${unpaid.status}`);
  process.exit(1);
}
const required = decodePaymentRequiredHeader(prHeader);
console.log("402 PAYMENT-REQUIRED (decoded):");
console.dir(required, { depth: null });

// 2. Check the offer before signing anything.
const offer = required.accepts.find((a) => a.network === NETWORK && a.scheme === "exact");
const problems: string[] = [];
if (!offer) problems.push(`no exact offer on ${NETWORK}`);
else {
  if (offer.amount !== EXPECTED_AMOUNT) problems.push(`amount ${offer.amount} != ${EXPECTED_AMOUNT}`);
  if (offer.asset.toLowerCase() !== USDC.toLowerCase()) problems.push(`asset ${offer.asset} != ${USDC}`);
  if (offer.payTo.toLowerCase() !== expectedPayTo.toLowerCase()) problems.push(`payTo ${offer.payTo} != ${expectedPayTo}`);
}
if (problems.length) {
  console.error(`REFUSED, nothing signed:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`\nchecks OK: scheme=${offer!.scheme} network=${offer!.network} amount=${offer!.amount} asset=${offer!.asset} payTo=${offer!.payTo} maxTimeoutSeconds=${offer!.maxTimeoutSeconds}`);

// 3. Paid call. Only accept the exact offer we checked; cap spend at the expected amount.
const signer = privateKeyToAccount(requireEnv("BUYER_PRIVATE_KEY") as Hex);
console.log(`buyer ${signer.address}`);
const client = new x402Client((_v, accepts) => {
  const match = accepts.find((a) =>
    a.network === NETWORK && a.scheme === "exact" && a.amount === EXPECTED_AMOUNT &&
    a.asset.toLowerCase() === USDC.toLowerCase() && a.payTo.toLowerCase() === expectedPayTo.toLowerCase());
  if (!match) throw new Error("REFUSED: paid-call 402 differs from checked offer");
  return match;
});
client.register(NETWORK, new ExactEvmScheme(signer));
const paidFetch = wrapFetchWithPayment(fetch, client);

const t0 = performance.now();
const res = await paidFetch(url);
const ms = Math.round(performance.now() - t0);
const body = await res.text();
console.log(`\nHTTP ${res.status} in ${ms}ms`);
console.log(`body: ${body}`);

const prResp = res.headers.get("PAYMENT-RESPONSE");
if (!prResp) {
  console.error("no PAYMENT-RESPONSE header");
  process.exit(1);
}
const settle = decodePaymentResponseHeader(prResp);
console.log("PAYMENT-RESPONSE (decoded):");
console.dir(settle, { depth: null });
if (!settle.success || !settle.transaction) process.exit(1);
console.log(`\ntx: ${settle.transaction}\n${EXPLORER_TX}${settle.transaction}`);
