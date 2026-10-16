// Replay test. A: one signed payment sent 2x sequentially then 5x in parallel -> exactly one 200 and one Transfer.
// B (race): a fresh signed payment fired 5x in parallel first -> exactly one 200 and one Transfer.
import { decodePaymentResponseHeader } from "@x402/fetch";
import { USDC } from "@agent/shared";
import { buyer, buyerClients, chain, check, done, requireAddress, sellerUrl, usdc, usdcBalance, waitForTransfers } from "./lib.js";

const path = process.env.TEST_PATH ?? "/ping";
const url = `${sellerUrl}${path}`;
const payTo = requireAddress(process.env.TEST_PAYTO_VAR ?? "SELLER_DATA_ADDRESS");
const { http } = buyerClients();

async function signOnce(): Promise<{ headers: Record<string, string>; amount: bigint }> {
  const r = await fetch(url);
  if (r.status !== 402) throw new Error(`expected 402, got ${r.status}`);
  const pr = http.getPaymentRequiredResponse((h) => r.headers.get(h), await r.json().catch(() => undefined));
  const offer = pr.accepts[0];
  if (offer.payTo.toLowerCase() !== payTo.toLowerCase() || offer.asset.toLowerCase() !== USDC.toLowerCase())
    throw new Error("402 offer does not match expected payTo/asset; refusing to sign");
  const payload = await http.createPaymentPayload(pr);
  return { headers: http.encodePaymentSignatureHeader(payload), amount: BigInt(offer.amount) };
}

async function send(headers: Record<string, string>) {
  const r = await fetch(url, { headers });
  const pr = r.headers.get("PAYMENT-RESPONSE");
  const tx = pr ? decodePaymentResponseHeader(pr).transaction : undefined;
  await r.text();
  return { status: r.status, tx };
}

const startBlock = await chain.getBlockNumber();
const [b0, s0] = await Promise.all([usdcBalance(buyer.address), usdcBalance(payTo)]);
console.log(`buyer ${buyer.address}  seller ${payTo}  url ${url}  startBlock ${startBlock}\n`);

// A: sequential then parallel with the same authorisation.
const a = await signOnce();
const seq = [await send(a.headers), await send(a.headers)];
const par = await Promise.all(Array.from({ length: 5 }, () => send(a.headers)));
const allA = [...seq, ...par];
console.log("A sequential:", seq.map((x) => x.status).join(", "));
console.log("A parallel:  ", par.map((x) => x.status).join(", "));
const okA = allA.filter((x) => x.status === 200);
check(okA.length === 1 && seq[0].status === 200, "A: exactly one 200, and it is the first request");
check(allA.filter((x) => x.status === 409).length === 6, "A: the other 6 are 409");
check(!!okA[0]?.tx, `A: 200 carries tx ${okA[0]?.tx}`);
// Same signed authorisation, re-encoded: different header bytes, same EIP-3009 nonce.
const [hName, hVal] = Object.entries(a.headers)[0];
const reencoded = Buffer.from(JSON.stringify(JSON.parse(Buffer.from(hVal, "base64").toString()), null, 1)).toString("base64");
const re = await send({ [hName]: reencoded });
check(reencoded !== hVal && re.status === 409, `A: re-encoded header with same nonce -> ${re.status}`);

// B: race. Fresh authorisation, 5 copies at once.
const b = await signOnce();
const race = await Promise.all(Array.from({ length: 5 }, () => send(b.headers)));
console.log("B parallel:  ", race.map((x) => x.status).join(", "));
const okB = race.filter((x) => x.status === 200);
check(okB.length === 1, "B: exactly one 200 out of 5 parallel");
check(race.filter((x) => x.status === 409).length === 4, "B: the other 4 are 409");

// Chain: exactly one Transfer per accepted payment, to this seller.
const winners = [okA[0]?.tx, okB[0]?.tx].filter(Boolean) as string[];
const transfers = await waitForTransfers(buyer.address, startBlock, winners.length);
console.log("\non-chain Transfers from buyer since start:");
for (const t of transfers) console.log(`  ${t.tx} -> ${t.to} ${t.value} units  https://sepolia.basescan.org/tx/${t.tx}`);
const txA = transfers.filter((t) => t.tx === okA[0]?.tx);
const txB = transfers.filter((t) => t.tx === okB[0]?.tx);
check(transfers.length === 2, `exactly 2 Transfers total (A + B), found ${transfers.length}`);
check(txA.length === 1 && txA[0].value === a.amount && txA[0].to.toLowerCase() === payTo.toLowerCase(), "A: one Transfer of the listed amount to seller");
check(txB.length === 1 && txB[0].value === b.amount && txB[0].to.toLowerCase() === payTo.toLowerCase(), "B: one Transfer of the listed amount to seller");

const [b1, s1] = await Promise.all([usdcBalance(buyer.address), usdcBalance(payTo)]);
console.log(`\nbuyer delta  ${usdc(b1 - b0)}\nseller delta ${usdc(s1 - s0)}`);
check(b0 - b1 === a.amount + b.amount, "buyer paid exactly A + B");
check(s1 - s0 === a.amount + b.amount, "seller received exactly A + B");
done();
