// Gas per settlement, measured from real settle receipts. Usage: tsx gas.ts <txhash> ...
import { createPublicClient, formatEther, http, type Hex } from "viem";
import { baseSepolia } from "viem/chains";
import { RPC_URL } from "@agent/shared";
const c = createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) });
let total = 0n;
const hashes = process.argv.slice(2) as Hex[];
for (const h of hashes) {
  const r = await c.getTransactionReceipt({ hash: h });
  const fee = r.gasUsed * r.effectiveGasPrice + ((r as { l1Fee?: bigint }).l1Fee ?? 0n);
  total += fee;
  console.log(`${h.slice(0, 10)} gasUsed ${r.gasUsed} price ${r.effectiveGasPrice} wei l1Fee ${(r as { l1Fee?: bigint }).l1Fee ?? 0n} fee ${formatEther(fee)} ETH`);
}
if (hashes.length) console.log(`average ${formatEther(total / BigInt(hashes.length))} ETH per settlement`);
