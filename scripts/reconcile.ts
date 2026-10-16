// Reconcile on-chain Base Sepolia USDC Transfer events against database ledger entries.
// Usage: tsx scripts/reconcile.ts [--since-block <n>] [--buyer <address>]
// Exit 0 = match, 1 = mismatch, 2 = could not run. Logic lives in packages/shared/src/reconcile.ts.
import "dotenv/config";
import type { PublicClient } from "viem";
import { 
  chain 
} from "./lib.js";
import { formatUsdc, type Address } from "../packages/shared/src/index.js";
import { reconcile, type Reconciliation } from "../packages/shared/src/reconcile.js";

function parseAddress(v: string): Address {
  if (!/^0x[0-9a-fA-F]{40}$/.test(v)) {
    console.error(`FATAL: invalid address format: ${v}`);
    process.exit(1);
  }
  return v as Address;
}

function parseArgs(): { sinceBlock: bigint | null; buyer: Address } {
  const args = process.argv.slice(2);
  let sinceBlock: bigint | null = null;
  let buyerAddr: Address | null = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--since-block" && args[i + 1]) {
      const val = args[++i];
      if (!/^\d+$/.test(val)) {
        console.error(`FATAL: --since-block must be a non-negative integer, got '${val}'`);
        process.exit(1);
      }
      sinceBlock = BigInt(val);
    } else if (arg.startsWith("--since-block=")) {
      const val = arg.split("=")[1];
      if (!/^\d+$/.test(val)) {
        console.error(`FATAL: --since-block must be a non-negative integer, got '${val}'`);
        process.exit(1);
      }
      sinceBlock = BigInt(val);
    } else if (arg === "--buyer" && args[i + 1]) {
      buyerAddr = parseAddress(args[++i]);
    } else if (arg.startsWith("--buyer=")) {
      buyerAddr = parseAddress(arg.split("=")[1]);
    }
  }

  const defaultBuyer = (process.env.BUYER_ADDRESS ? process.env.BUYER_ADDRESS : null) as Address | null;
  const buyer = buyerAddr ?? defaultBuyer;
  if (!buyer) {
    console.error("FATAL: missing buyer address. Set BUYER_ADDRESS in .env or pass --buyer <0x...>");
    process.exit(1);
  }

  return { sinceBlock, buyer };
}

async function main() {
  const { sinceBlock, buyer } = parseArgs();
  let r: Reconciliation;
  try {
    r = await reconcile(chain as PublicClient, buyer, sinceBlock ?? undefined);
  } catch (e) {
    console.error(`NOT RUN: ${(e as Error).message}`);
    process.exit(2);
  }
  console.log("=== KURUKSHETRA RECONCILIATION AUDIT ===");
  console.log(`Buyer:       ${buyer}`);
  console.log(`Block Range: ${r.since_block} .. ${r.latest_block} (ledger rows since ${r.since_time})`);
  console.log("\n--- Audit Summary ---");
  console.log(`On-chain Transfer count: ${r.chain_transfers}`);
  console.log(`On-chain Total Paid:     ${formatUsdc(BigInt(r.chain_total_units))} USDC (${r.chain_total_units} base units)`);
  console.log(`Ledger Settled Rows:     ${r.ledger_paid_rows}`);
  console.log(`Ledger Total Paid:       ${formatUsdc(BigInt(r.ledger_total_units))} USDC (${r.ledger_total_units} base units)`);
  console.log(`Difference (Chain - DB): ${formatUsdc(BigInt(r.difference_units))} USDC (${r.difference_units} units)`);
  for (const t of r.on_chain_not_in_ledger) console.log(`  on chain, not in ledger: ${t}`);
  for (const t of r.in_ledger_not_on_chain) console.log(`  in ledger, not on chain: ${t}`);
  if (r.match) {
    console.log("\n[PASS] RECONCILIATION PASSED: Exact match to the last base unit.");
    process.exit(0);
  }
  console.log("\n[FAIL] RECONCILIATION MISMATCH.");
  process.exit(1);
}

main();
