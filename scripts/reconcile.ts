// Reconcile on-chain Base Sepolia USDC Transfer events against database ledger entries.
// Usage: tsx scripts/reconcile.ts [--since-block <n>] [--buyer <address>]
import "dotenv/config";
import { parseAbiItem } from "viem";
import { 
  chain 
} from "./lib.js";
import { 
  NETWORK, 
  USDC, 
  formatUsdc, 
  type Address 
} from "../packages/shared/src/index.js";
import { db } from "../packages/shared/src/db.js";

const transferEvent = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
// Base Sepolia public RPC enforces max 200 block range per eth_getLogs call
const CHUNK_SIZE = 150n;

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

async function fetchTransfersChunked(buyer: Address, fromBlock: bigint, toBlock: bigint) {
  const allTransfers: Array<{ tx: string; to: Address; value: bigint }> = [];
  const seenEvents = new Set<string>();
  
  for (let start = fromBlock; start <= toBlock; start += CHUNK_SIZE) {
    const end = start + CHUNK_SIZE - 1n > toBlock ? toBlock : start + CHUNK_SIZE - 1n;
    const logs = await chain.getLogs({
      address: USDC,
      event: transferEvent,
      args: { from: buyer },
      fromBlock: start,
      toBlock: end,
    });
    for (const l of logs) {
      const eventKey = `${l.transactionHash}-${l.logIndex}`;
      if (!seenEvents.has(eventKey)) {
        seenEvents.add(eventKey);
        allTransfers.push({ tx: l.transactionHash!, to: l.args.to!, value: l.args.value! });
      }
    }
  }

  return allTransfers;
}

async function main() {
  const { sinceBlock: requestedBlock, buyer } = parseArgs();

  const currentBlock = await chain.getBlockNumber();
  if (requestedBlock !== null && requestedBlock > currentBlock) {
    console.error(`FATAL: --since-block (${requestedBlock}) is greater than latest block (${currentBlock})`);
    process.exit(1);
  }

  // Default to recent 100 blocks if --since-block is not provided
  const sinceBlock = requestedBlock ?? (currentBlock > 100n ? currentBlock - 100n : 0n);

  console.log("=== KURUKSHETRA RECONCILIATION AUDIT ===");
  console.log(`Buyer:       ${buyer}`);
  console.log(`Block Range: ${sinceBlock} .. ${currentBlock} (latest)`);

  // 1. Fetch on-chain Transfer events in RPC-compliant chunks with deduplication
  const onChainTransfers = await fetchTransfersChunked(buyer, sinceBlock, currentBlock);
  let chainUnits = 0n;
  for (const t of onChainTransfers) {
    chainUnits += t.value;
  }

  // 2. Query ledger entries in Postgres for status IN ('paid', 'paid_output_rejected')
  const { rows } = await db().query<{ total_paid: string; row_count: string }>(
    `SELECT 
       COALESCE(SUM(amount_paid::numeric), 0)::text AS total_paid,
       COUNT(*)::text AS row_count
     FROM ledger_entries
     WHERE buyer ILIKE $1 AND status IN ('paid', 'paid_output_rejected')`,
    [buyer]
  );

  const ledgerUnits = BigInt(rows[0]?.total_paid ?? "0");
  const ledgerRowCount = Number(rows[0]?.row_count ?? "0");

  const diff = chainUnits - ledgerUnits;

  console.log("\n--- Audit Summary ---");
  console.log(`On-chain Transfer count: ${onChainTransfers.length}`);
  console.log(`On-chain Total Paid:     ${formatUsdc(chainUnits)} USDC (${chainUnits} base units)`);
  console.log(`Ledger Settled Rows:     ${ledgerRowCount}`);
  console.log(`Ledger Total Paid:       ${formatUsdc(ledgerUnits)} USDC (${ledgerUnits} base units)`);
  console.log(`Difference (Chain - DB): ${formatUsdc(diff)} USDC (${diff} units)`);

  if (diff === 0n) {
    console.log("\n[PASS] RECONCILIATION PASSED: Exact match to the last base unit.");
    process.exit(0);
  } else {
    console.error(`\n[FAIL] RECONCILIATION FAILED: Difference of ${diff} base units detected.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("FATAL: reconcile failed:", err);
  process.exit(1);
});
