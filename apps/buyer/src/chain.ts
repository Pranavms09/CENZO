// On-chain reads used to settle "did it really charge?" questions. Event and function signatures were
// checked against a real Base Sepolia settle receipt: topic0 0x98de5035...10a5 = AuthorizationUsed(address,bytes32).
import { createPublicClient, decodeEventLog, http, parseAbi, parseAbiItem, erc20Abi, type Address, type Hex } from "viem";
import { baseSepolia } from "viem/chains";
import { RPC_URL, USDC } from "@agent/shared";

export type Chain = {
  /** true if the EIP-3009 authorisation (from, nonce) has been used on chain. */
  authorizationUsed(from: Address, nonce: Hex): Promise<boolean>;
  /** Tx hash of the AuthorizationUsed event for (from, nonce), searched from `fromBlock`. */
  findAuthorizationTx(from: Address, nonce: Hex, fromBlock: bigint): Promise<Hex | null>;
  /** Check the tx moved exactly `value` USDC from -> to. Returns a problem string or null. */
  verifyTransfer(tx: Hex, from: Address, to: Address, value: bigint): Promise<string | null>;
  blockNumber(): Promise<bigint>;
};

const usdcAbi = parseAbi(["function authorizationState(address authorizer, bytes32 nonce) view returns (bool)"]);
const authUsed = parseAbiItem("event AuthorizationUsed(address indexed authorizer, bytes32 indexed nonce)");
const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

// sepolia.base.org rejects eth_getLogs spanning more than 200 blocks.
export const LOG_RANGE = 200n;

/** Run `get` over [from, to] in LOG_RANGE windows, a few at a time, and concatenate results in block order. */
export async function scanLogs<T>(from: bigint, to: bigint, get: (s: bigint, e: bigint) => Promise<T[]>, parallel = 5): Promise<T[]> {
  const windows: [bigint, bigint][] = [];
  for (let s = from; s <= to; s += LOG_RANGE) windows.push([s, s + LOG_RANGE - 1n > to ? to : s + LOG_RANGE - 1n]);
  const out: T[][] = [];
  for (let i = 0; i < windows.length; i += parallel)
    out.push(...(await Promise.all(windows.slice(i, i + parallel).map(([s, e]) => get(s, e)))));
  return out.flat();
}

export function realChain(): Chain {
  const c = createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) });
  return {
    authorizationUsed: (from, nonce) => c.readContract({ address: USDC, abi: usdcAbi, functionName: "authorizationState", args: [from, nonce] }),
    async findAuthorizationTx(from, nonce, fromBlock) {
      const latest = await c.getBlockNumber();
      const logs = await scanLogs(fromBlock, latest, (s, e) =>
        c.getLogs({ address: USDC, event: authUsed, args: { authorizer: from, nonce }, fromBlock: s, toBlock: e }));
      return logs[0]?.transactionHash ?? null;
    },
    async verifyTransfer(tx, from, to, value) {
      const r = await c.getTransactionReceipt({ hash: tx });
      const logs = r.logs.filter((l) => l.address.toLowerCase() === USDC.toLowerCase());
      for (const l of logs) {
        try {
          const e = decodeEventLog({ abi: [transfer], data: l.data, topics: l.topics });
          if (e.args.from.toLowerCase() === from.toLowerCase() && e.args.to.toLowerCase() === to.toLowerCase() && e.args.value === value) return null;
        } catch {
          // not a Transfer
        }
      }
      return `tx ${tx} has no USDC Transfer ${from} -> ${to} of ${value}`;
    },
    blockNumber: () => c.getBlockNumber(),
  };
}

export const usdcBalanceOf = (a: Address) =>
  createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) }).readContract({ address: USDC, abi: erc20Abi, functionName: "balanceOf", args: [a] });
