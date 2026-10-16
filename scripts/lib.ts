// Shared helpers for test scripts: buyer x402 client, chain reads, assertions.
import "dotenv/config";
import { createPublicClient, http, erc20Abi, parseAbiItem } from "viem";
import { baseSepolia } from "viem/chains";
import { privateKeyToAccount } from "viem/accounts";
import { x402Client, x402HTTPClient } from "@x402/fetch";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { NETWORK, RPC_URL, USDC, assertTestnetEnv, requireAddress, requireEnv, formatUsdc, type Address, type Hex } from "@agent/shared";

assertTestnetEnv();

export const chain = createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) });
export const buyer = privateKeyToAccount(requireEnv("BUYER_PRIVATE_KEY") as Hex);
export const sellerUrl = process.env.SELLER_URL ?? "http://localhost:4021";

export function buyerClients() {
  const client = new x402Client();
  client.register(NETWORK, new ExactEvmScheme(buyer));
  return { client, http: new x402HTTPClient(client) };
}

export const usdcBalance = (a: Address) =>
  chain.readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [a] });

const transferEvent = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
export async function transfersFrom(from: Address, fromBlock: bigint) {
  const logs = await chain.getLogs({ address: USDC, event: transferEvent, args: { from }, fromBlock, toBlock: "latest" });
  return logs.map((l) => ({ tx: l.transactionHash, to: l.args.to!, value: l.args.value! }));
}

/** Wait until `expected` transfers appear, then `settleMs` more so late extras would also show up. */
export async function waitForTransfers(from: Address, fromBlock: bigint, expected: number, settleMs = 10_000) {
  const deadline = Date.now() + 30_000;
  while ((await transfersFrom(from, fromBlock)).length < expected && Date.now() < deadline) await sleep(2000);
  await sleep(settleMs);
  return transfersFrom(from, fromBlock);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const usdc = (u: bigint) => `${u >= 0n ? "+" : ""}${formatUsdc(u)} USDC (${u} units)`;
export { requireAddress };

let failures = 0;
export function check(ok: boolean, label: string) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}
export function done(): never {
  console.log(failures ? `\n${failures} check(s) FAILED` : "\nALL CHECKS PASSED");
  process.exit(failures ? 1 : 0);
}
