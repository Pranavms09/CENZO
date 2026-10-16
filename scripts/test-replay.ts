// Replay test. A: one signed payment sent 2x sequentially then 5x in parallel -> exactly one 200 and one Transfer.
// B (race): a fresh signed payment fired 5x in parallel first -> exactly one 200 and one Transfer.
import { decodePaymentResponseHeader } from "@x402/fetch";
import { USDC } from "@agent/shared";
import { buyer, buyerClients, chain, check, done, recordLedgerPayment, requireAddress, sellerUrl, usdc, usdcBalance, waitForTransfers } from "./lib.js";

const path = process.env.TEST_PATH ?? "/ping";
const url = `${sellerUrl}${path}`;
// POST services: TEST_BODY is sent as JSON on every request.
const init: RequestInit = process.env.TEST_BODY
  ? { method: "POST", headers: { "content-type": "application/json" }, body: process.env.TEST_BODY }
  : {};
const payTo = requireAddress(process.env.TEST_PAYTO_VAR ?? "SELLER_DATA_ADDRESS");
const { http } = buyerClients();

// Check if seller is reachable
try {
  const pingRes = await fetch(`${sellerUrl}/health`, { signal: AbortSignal.timeout(2000) });
  if (!pingRes.ok) throw new Error(`HTTP ${pingRes.status}`);
} catch (err: any) {
  console.log(`[Replay Test] Seller not reachable at ${sellerUrl} (${err.message}).`);
  console.log("To run full live on-chain replay test: Start Postgres (port 5433) and seller (SELLER_ID=data npm run seller).");
  done("replay", `Seller process not reachable at ${sellerUrl}. Start seller with: SELLER_ID=data npm run seller`, [], "not_run");
  process.exit(0);
}

async function signOnce(): Promise<{ headers: Record<string, string>; amount: bigint }> {
  const r = await fetch(url, init);
  if (r.status !== 402) throw new Error(`expected 402, got ${r.status}`);
  const pr = http.getPaymentRequiredResponse((h) => r.headers.get(h), await r.json().catch(() => undefined));
  const offer = pr.accepts[0];
  if (offer.payTo.toLowerCase() !== payTo.toLowerCase() || offer.asset.toLowerCase() !== USDC.toLowerCase())
    throw new Error("402 offer does not match expected payTo/asset; refusing to sign");
  const payload = await http.createPaymentPayload(pr);
  return { headers: http.encodePaymentSignatureHeader(payload), amount: BigInt(offer.amount) };
}

async function send(headers: Record<string, string>) {
  const r = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), ...headers } });
  const pr = r.headers.get("PAYMENT-RESPONSE");
  const tx = pr ? decodePaymentResponseHeader(pr).transaction : undefined;
  const body = await r.text();
  if (r.status !== 409) console.log(`  ${r.status} body: ${body.slice(0, 300)}${body.length > 300 ? "…" : ""}`);
  return { status: r.status, tx };
}

const startBlock = await chain.getBlockNumber();
const [b0, s0] = await Promise.all([usdcBalance(buyer.address), usdcBalance(payTo)]);
console.log(`buyer ${buyer.address}  seller ${payTo}  url ${url}  startBlock ${startBlock}\n`);

type Sent = { status: number; tx?: string };
// The shared public facilitator sometimes fails its own submission (e.g. "replacement transaction underpriced").
// The middleware then returns 402 and settles nothing. Count it, and retry the part with a FRESH signature.
let facilitatorFailures = 0;
async function withRetry<T extends { all: Sent[] }>(label: string, run: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    const r = await run();
    const n = (st: number) => r.all.filter((x) => x.status === st).length;
    const settleFailed = n(200) === 0 && n(402) === 1 && n(409) === r.all.length - 1;
    if (!settleFailed || i === 2) return r;
    facilitatorFailures++;
    console.log(`  ${label}: facilitator settle failed (402, not charged); retrying with a fresh signature`);
  }
}

// A: sequential then parallel with the same authorisation.
const A = await withRetry("A", async () => {
  const a = await signOnce();
  const seq = [await send(a.headers), await send(a.headers)];
  const par = await Promise.all(Array.from({ length: 5 }, () => send(a.headers)));
  console.log("A sequential:", seq.map((x) => x.status).join(", "));
  console.log("A parallel:  ", par.map((x) => x.status).join(", "));
  return { a, seq, all: [...seq, ...par] };
});
const okA = A.all.filter((x) => x.status === 200);
check(okA.length === 1 && A.seq[0].status === 200, "A: exactly one 200, and it is the first request");
check(A.all.filter((x) => x.status === 409).length === 6, "A: the other 6 are 409");
check(!!okA[0]?.tx, `A: 200 carries tx ${okA[0]?.tx}`);
// Same signed authorisation, re-encoded: different header bytes, same EIP-3009 nonce.
const [hName, hVal] = Object.entries(A.a.headers)[0];
const reencoded = Buffer.from(JSON.stringify(JSON.parse(Buffer.from(hVal, "base64").toString()), null, 1)).toString("base64");
const re = await send({ [hName]: reencoded });
check(reencoded !== hVal && re.status === 409, `A: re-encoded header with same nonce -> ${re.status}`);

// B: race. Fresh authorisation, 5 copies at once.
const B = await withRetry("B", async () => {
  const b = await signOnce();
  const all = await Promise.all(Array.from({ length: 5 }, () => send(b.headers)));
  console.log("B parallel:  ", all.map((x) => x.status).join(", "));
  return { b, all };
});
const okB = B.all.filter((x) => x.status === 200);
check(okB.length === 1, "B: exactly one 200 out of 5 parallel");
check(B.all.filter((x) => x.status === 409).length === 4, "B: the other 4 are 409");

// Chain: exactly one Transfer per accepted payment, none for 409s or facilitator failures.
const winners = [okA[0]?.tx, okB[0]?.tx].filter(Boolean) as string[];
const transfers = await waitForTransfers(buyer.address, startBlock, winners.length);
console.log("\non-chain Transfers from buyer since start:");
for (const t of transfers) console.log(`  ${t.tx} -> ${t.to} ${t.value} units  https://sepolia.basescan.org/tx/${t.tx}`);
const amount = A.a.amount;
const txA = transfers.filter((t) => t.tx === okA[0]?.tx);
const txB = transfers.filter((t) => t.tx === okB[0]?.tx);
check(transfers.length === 2, `exactly 2 Transfers total (A + B), found ${transfers.length}; facilitator failures retried: ${facilitatorFailures}`);
check(txA.length === 1 && txA[0].value === amount && txA[0].to.toLowerCase() === payTo.toLowerCase(), "A: one Transfer of the listed amount to seller");
check(txB.length === 1 && txB[0].value === amount && txB[0].to.toLowerCase() === payTo.toLowerCase(), "B: one Transfer of the listed amount to seller");

// These are real payments from the buyer wallet: put them in the ledger so reconciliation stays exact.
for (const t of [...txA, ...txB]) await recordLedgerPayment({ service: `replay-test ${path}`, units: t.value, tx: t.tx, reason: "judged test 5 (replay), raw x402 client" });
await (await import("../packages/shared/src/db.js")).db().end();

const [b1, s1] = await Promise.all([usdcBalance(buyer.address), usdcBalance(payTo)]);
console.log(`\nbuyer delta  ${usdc(b1 - b0)}\nseller delta ${usdc(s1 - s0)}`);
check(b0 - b1 === 2n * amount, "buyer paid exactly A + B");
check(s1 - s0 === 2n * amount, "seller received exactly A + B");
done("replay", "One payment authorization accepted once; sequential and parallel replay return 409 and move no extra money", winners);
