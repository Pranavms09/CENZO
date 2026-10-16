// Prints ETH and USDC balances on Base Sepolia for every *_ADDRESS in .env.
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { createPublicClient, http, erc20Abi, formatEther } from "viem";
import { baseSepolia } from "viem/chains";
import { RPC_URL, USDC, formatUsdc, assertTestnetEnv, type Address } from "@agent/shared";

assertTestnetEnv();
const client = createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) });

// Read .env directly: process.env has unrelated *_ADDRESS vars (e.g. DBUS_SESSION_BUS_ADDRESS).
const fileEnv = parse(readFileSync(".env"));
const entries = Object.entries(fileEnv).filter(([k, v]) => k.endsWith("_ADDRESS") && /^0x[0-9a-fA-F]{40}$/.test(v));
if (!entries.length) {
  console.error("No *_ADDRESS vars in .env. Run: npm run wallets");
  process.exit(1);
}

for (const [k, v] of entries) {
  const addr = v as Address;
  const [eth, usdc] = await Promise.all([
    client.getBalance({ address: addr }),
    client.readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [addr] }),
  ]);
  console.log(`${k.replace(/_ADDRESS$/, "").padEnd(20)} ${addr}  ETH ${formatEther(eth).padEnd(12)} USDC ${formatUsdc(usdc)} (${usdc} units)`);
}
