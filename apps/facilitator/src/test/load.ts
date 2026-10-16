// Live load test against our facilitator: N sequential then M parallel verify+settle of fresh EIP-3009
// payments (buyer -> seller-data, 1000 units each). Expects zero failures and one USDC Transfer each.
// Usage: tsx load.ts [sequential=20] [parallel=5]   (FACILITATOR_URL defaults to http://localhost:4040)
import "dotenv/config";
import { createPublicClient, http, parseAbiItem, formatEther, type Hex } from "viem";
import { baseSepolia } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import { x402Client } from "@x402/core/client";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import type { PaymentRequirements } from "@x402/core/types";
import { NETWORK, RPC_URL, USDC, USDC_EIP712, EXPLORER_TX, requireAddress, requireEnv } from "@agent/shared";

const SEQ = Number(process.argv[2] ?? 20), PAR = Number(process.argv[3] ?? 5);
const url = (process.env.FACILITATOR_URL || "http://localhost:4040").replace(/\/$/, "");
const buyer = privateKeyToAccount(requireEnv("BUYER_PRIVATE_KEY") as Hex);
const payTo = requireAddress("SELLER_DATA_ADDRESS");
const facAddr = requireAddress("FACILITATOR_ADDRESS");
const client = new x402Client().register(NETWORK, new ExactEvmScheme(buyer));
const pub = createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) });
const requirements: PaymentRequirements = { scheme: "exact", network: NETWORK, asset: USDC, amount: "1000", payTo, maxTimeoutSeconds: 60, extra: { ...USDC_EIP712 } };

let failures = 0;
const check = (ok: boolean, l: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${l}`); if (!ok) failures++; };
const post = async (path: string, body: unknown) => (await fetch(`${url}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();

async function one(i: number): Promise<{ ok: boolean; tx?: string; err?: string; ms: number }> {
  const t0 = Date.now();
  const paymentPayload = await client.createPaymentPayload({ x402Version: 2, resource: { url: "http://load.test/" + i }, accepts: [requirements] });
  const v = await post("/verify", { paymentPayload, paymentRequirements: requirements });
  if (!v.isValid) return { ok: false, err: `verify: ${v.invalidReason} ${v.invalidMessage ?? ""}`, ms: Date.now() - t0 };
  const s = await post("/settle", { paymentPayload, paymentRequirements: requirements });
  return s.success ? { ok: true, tx: s.transaction, ms: Date.now() - t0 } : { ok: false, err: `settle: ${s.errorReason} ${s.errorMessage ?? ""}`, ms: Date.now() - t0 };
}

const startBlock = await pub.getBlockNumber();
const eth0 = await pub.getBalance({ address: facAddr });
const results: Awaited<ReturnType<typeof one>>[] = [];
for (let i = 0; i < SEQ; i++) { const r = await one(i); results.push(r); console.log(`seq ${i} ${r.ok ? r.tx : r.err} ${r.ms}ms`); }
const par = await Promise.all(Array.from({ length: PAR }, (_, i) => one(SEQ + i)));
par.forEach((r, i) => console.log(`par ${i} ${r.ok ? r.tx : r.err} ${r.ms}ms`));
results.push(...par);

const ok = results.filter((r) => r.ok);
check(ok.length === SEQ + PAR, `${ok.length}/${SEQ + PAR} settlements succeeded`);
check(new Set(ok.map((r) => r.tx)).size === ok.length, "every settlement has its own tx");

// Every tx must carry exactly one 1000-unit Transfer buyer -> seller-data. eth_getLogs: 200-block windows.
const latest = await pub.getBlockNumber();
const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const logs = [];
for (let s = startBlock; s <= latest; s += 200n)
  logs.push(...(await pub.getLogs({ address: USDC, event: transfer, args: { from: buyer.address, to: payTo }, fromBlock: s, toBlock: s + 199n > latest ? latest : s + 199n })));
const byTx = new Set(logs.filter((l) => l.args.value === 1000n).map((l) => l.transactionHash.toLowerCase()));
check(ok.every((r) => byTx.has(r.tx!.toLowerCase())), `chain shows a 1000-unit Transfer for each tx (${byTx.size} found)`);
const eth1 = await pub.getBalance({ address: facAddr });
const spent = eth0 - eth1;
console.log(`facilitator gas spent ${formatEther(spent)} ETH for ${ok.length} settlements = ${formatEther(ok.length ? spent / BigInt(ok.length) : 0n)} ETH each`);
if (ok[0]) console.log(`example: ${EXPLORER_TX}${ok[0].tx}`);
console.log(failures ? `\n${failures} check(s) FAILED` : "\nALL CHECKS PASSED");
process.exit(failures ? 1 : 0);
