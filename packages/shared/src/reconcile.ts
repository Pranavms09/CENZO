// Single reconciliation implementation: USDC Transfers out of the buyer wallet on chain vs. ledger_entries
// rows that moved money. Used by scripts/reconcile.ts, the buyer's /dev/reconcile and the live tests.
import { parseAbiItem, type PublicClient } from "viem";
import { USDC, type Address } from "./index.js";
import { db } from "./db.js";

// sepolia.base.org rejects eth_getLogs spanning more than 200 blocks.
export const LOG_RANGE = 200n;
export const MAX_RECONCILE_BLOCKS = 20_000n; // ~11 h of 2 s blocks = 100 log requests
const BLOCK_SECONDS = 2;
const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

/** Run `get` over [from, to] in LOG_RANGE windows, a few at a time, results in block order. */
export async function scanLogs<T>(from: bigint, to: bigint, get: (s: bigint, e: bigint) => Promise<T[]>, parallel = 5): Promise<T[]> {
  const windows: [bigint, bigint][] = [];
  for (let s = from; s <= to; s += LOG_RANGE) windows.push([s, s + LOG_RANGE - 1n > to ? to : s + LOG_RANGE - 1n]);
  const out: T[][] = [];
  for (let i = 0; i < windows.length; i += parallel)
    out.push(...(await Promise.all(windows.slice(i, i + parallel).map(([s, e]) => get(s, e)))));
  return out.flat();
}

/** Default start: RECONCILE_SINCE_BLOCK, else the block just before the buyer's first ledger row. */
export async function defaultSinceBlock(client: PublicClient, buyer: Address, latest: bigint): Promise<bigint> {
  const env = process.env.RECONCILE_SINCE_BLOCK;
  if (env && /^\d+$/.test(env)) return BigInt(env);
  const first = (await db().query<{ t: Date | null }>(`SELECT min(created_at) AS t FROM ledger_entries WHERE lower(buyer) = lower($1)`, [buyer])).rows[0].t;
  if (!first) return latest;
  const back = BigInt(Math.ceil((Date.now() - first.getTime()) / 1000 / BLOCK_SECONDS) + 30); // 60 s margin
  return latest > back ? latest - back : 0n;
}

export type Reconciliation = {
  since_block: string; latest_block: string; since_time: string;
  ledger_total_units: string; chain_total_units: string; difference_units: string; match: boolean;
  ledger_paid_rows: number; chain_transfers: number;
  on_chain_not_in_ledger: string[]; in_ledger_not_on_chain: string[]; ledger_paid_rows_without_tx: number;
};

/**
 * Compare chain and ledger over the same window: Transfers from `sinceBlock` to latest, and ledger rows
 * (status paid / paid_output_rejected) created at or after that block's timestamp.
 */
export async function reconcile(client: PublicClient, buyer: Address, sinceBlock?: bigint): Promise<Reconciliation> {
  const latest = await client.getBlockNumber();
  const since = sinceBlock ?? (await defaultSinceBlock(client, buyer, latest));
  if (since > latest) throw new Error(`since_block ${since} is after latest block ${latest}`);
  if (latest - since > MAX_RECONCILE_BLOCKS) throw new Error(`since_block too far back (max ${MAX_RECONCILE_BLOCKS} blocks); set RECONCILE_SINCE_BLOCK`);
  const sinceTime = new Date(Number((await client.getBlock({ blockNumber: since })).timestamp) * 1000);

  const chainTx = new Map<string, bigint>();
  const logs = await scanLogs(since, latest, (s, e) => client.getLogs({ address: USDC, event: transfer, args: { from: buyer }, fromBlock: s, toBlock: e }));
  for (const l of logs) chainTx.set(l.transactionHash.toLowerCase(), (chainTx.get(l.transactionHash.toLowerCase()) ?? 0n) + l.args.value!);

  const { rows } = await db().query<{ tx_hash: string | null; amount_paid: string }>(
    `SELECT tx_hash, amount_paid FROM ledger_entries
     WHERE lower(buyer) = lower($1) AND status IN ('paid', 'paid_output_rejected') AND created_at >= $2`,
    [buyer, sinceTime]);
  const ledgerTotal = rows.reduce((s, r) => s + BigInt(r.amount_paid), 0n);
  const chainTotal = [...chainTx.values()].reduce((s, v) => s + v, 0n);
  const ledgerTx = new Set(rows.map((r) => r.tx_hash?.toLowerCase()).filter(Boolean) as string[]);
  return {
    since_block: since.toString(), latest_block: latest.toString(), since_time: sinceTime.toISOString(),
    ledger_total_units: ledgerTotal.toString(), chain_total_units: chainTotal.toString(),
    difference_units: (chainTotal - ledgerTotal).toString(), match: chainTotal === ledgerTotal,
    ledger_paid_rows: rows.length, chain_transfers: chainTx.size,
    on_chain_not_in_ledger: [...chainTx.keys()].filter((t) => !ledgerTx.has(t)),
    in_ledger_not_on_chain: [...ledgerTx].filter((t) => !chainTx.has(t)),
    ledger_paid_rows_without_tx: rows.filter((r) => !r.tx_hash).length,
  };
}
