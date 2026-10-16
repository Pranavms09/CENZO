// Shared helpers for test scripts: buyer x402 client, chain reads, assertions.
import { spawnSync } from "node:child_process";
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

import { writeFileSync, mkdirSync } from "node:fs";

export type TestResultShape = {
  test: string;
  status: "pass" | "fail" | "not_run";
  summary: string;
  tx_hashes: string[];
  ran_at: string;
};

export function recordTestResult(
  test: string,
  status: "pass" | "fail" | "not_run",
  summary: string,
  tx_hashes: string[] = []
): TestResultShape {
  const result: TestResultShape = {
    test,
    status,
    summary,
    tx_hashes,
    ran_at: new Date().toISOString(),
  };
  try {
    mkdirSync("docs/test-results", { recursive: true });
    writeFileSync(`docs/test-results/${test}.json`, JSON.stringify(result, null, 2) + "\n");
  } catch (e) {
    console.error(`Failed to write test result for ${test}:`, e);
  }
  return result;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const usdc = (u: bigint) => `${u >= 0n ? "+" : ""}${formatUsdc(u)} USDC (${u} units)`;
export { requireAddress };

let failures = 0;
export function check(ok: boolean, label: string) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures++;
}
export function done(
  testName?: string,
  summary?: string,
  txHashes: string[] = [],
  explicitStatus?: "pass" | "fail" | "not_run"
): void {
  const passed = failures === 0;
  if (!explicitStatus || explicitStatus !== "not_run") {
    console.log(passed ? "\nALL CHECKS PASSED" : `\n${failures} check(s) FAILED`);
  }
  if (testName) {
    recordTestResult(
      testName,
      explicitStatus ?? (passed ? "pass" : "fail"),
      summary ?? (passed ? "All checks passed" : `${failures} checks failed`),
      txHashes
    );
  }
  process.exitCode = (explicitStatus === "not_run" || passed) ? 0 : 1;
}

/** Run a judged test through the real buyer (apps/buyer/src/test/live.ts), which records docs/test-results. */
export function runBuyerLive(mode: "happy" | "budget" | "price" | "junk" | "standard"): never {
  const r = spawnSync("npx", ["tsx", "apps/buyer/src/test/live.ts", mode], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}

/**
 * Tests that pay from the buyer wallet outside the agent (raw x402 client) must still write a ledger row,
 * or reconciliation (every payment from the buyer wallet is in the ledger) breaks on the next run.
 */
export async function recordLedgerPayment(p: { service: string; units: bigint; tx: string; reason: string }): Promise<void> {
  const { db } = await import("../packages/shared/src/db.js");
  await db().query(
    `INSERT INTO ledger_entries (buyer, service_id, service_name, listed_price, asked_price, amount_paid, tx_hash, status, latency_ms, reason)
     VALUES ($1, $2, $2, $3, $3, $3, $4, 'paid', NULL, $5)`,
    [buyer.address, p.service, p.units.toString(), p.tx, p.reason],
  );
}
