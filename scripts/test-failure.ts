// Seller-failure test: a paid request the seller cannot fulfil returns an error and moves no money.
// Cases come from TEST_FAILURE_CASES (JSON [{name,path,method?,body?}]) or default to bad input on /ping.
import { decodePaymentResponseHeader } from "@x402/fetch";
import { USDC } from "@agent/shared";
import { buyer, buyerClients, chain, check, done, requireAddress, sellerUrl, usdc, usdcBalance, waitForTransfers } from "./lib.js";

type Case = { name: string; path: string; method?: "GET" | "POST"; body?: unknown };
const cases: Case[] = process.env.TEST_FAILURE_CASES
  ? JSON.parse(process.env.TEST_FAILURE_CASES)
  : [{ name: "bad input on /ping", path: "/ping?bogus=1" }];
const payTo = requireAddress(process.env.TEST_PAYTO_VAR ?? "SELLER_DATA_ADDRESS");
const { http } = buyerClients();

// Check if seller is reachable
try {
  const pingRes = await fetch(`${sellerUrl}/health`, { signal: AbortSignal.timeout(2000) });
  if (!pingRes.ok) throw new Error(`HTTP ${pingRes.status}`);
} catch (err: any) {
  console.log(`[Seller Failure Test] Seller not reachable at ${sellerUrl} (${err.message}).`);
  console.log("To run full live on-chain failure test: Start Postgres (port 5433) and seller (SELLER_ID=data npm run seller).");
  done("seller_failure", `Seller process not reachable at ${sellerUrl}. Start seller with: SELLER_ID=data npm run seller`, [], "not_run");
  process.exit(0);
}

const startBlock = await chain.getBlockNumber();
const [b0, s0] = await Promise.all([usdcBalance(buyer.address), usdcBalance(payTo)]);
console.log(`buyer ${buyer.address}  seller ${payTo}  startBlock ${startBlock}\n`);

for (const c of cases) {
  const url = `${sellerUrl}${c.path}`;
  const init: RequestInit = c.method === "POST"
    ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c.body ?? {}) }
    : {};
  const r402 = await fetch(url, init);
  check(r402.status === 402, `${c.name}: unpaid call gets 402`);
  const pr = http.getPaymentRequiredResponse((h) => r402.headers.get(h), await r402.json().catch(() => undefined));
  if (pr.accepts[0].payTo.toLowerCase() !== payTo.toLowerCase() || pr.accepts[0].asset.toLowerCase() !== USDC.toLowerCase())
    throw new Error("402 offer mismatch; refusing to sign");
  const sig = http.encodePaymentSignatureHeader(await http.createPaymentPayload(pr));

  const paid = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), ...sig } });
  const body = await paid.text();
  const prh = paid.headers.get("PAYMENT-RESPONSE");
  const settled = prh ? decodePaymentResponseHeader(prh) : undefined;
  console.log(`  ${c.name}: HTTP ${paid.status} ${body.slice(0, 160)}`);
  check(paid.status >= 400, `${c.name}: paid call returns an error (${paid.status})`);
  check(!settled?.success, `${c.name}: no successful settlement header`);

  const again = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), ...sig } });
  await again.text();
  check(again.status === 409, `${c.name}: same authorisation retried -> 409 (claim stays consumed)`);
}

const transfers = await waitForTransfers(buyer.address, startBlock, 0);
for (const t of transfers) console.log(`  UNEXPECTED Transfer ${t.tx} -> ${t.to} ${t.value}`);
check(transfers.length === 0, "no USDC Transfer from buyer on chain");
const [b1, s1] = await Promise.all([usdcBalance(buyer.address), usdcBalance(payTo)]);
console.log(`\nbuyer delta  ${usdc(b1 - b0)}\nseller delta ${usdc(s1 - s0)}`);
check(b1 === b0 && s1 === s0, "balances unchanged");
done("seller_failure", "Unfulfillable requests return error >= 400 and move zero money on chain", []);
