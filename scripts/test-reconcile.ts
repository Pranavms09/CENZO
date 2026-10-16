// Judged Test 2: Reconciliation.
// Pass when the sum of paid ledger rows equals USDC Transfers out of the buyer wallet, to the last unit,
// over the same window (packages/shared/src/reconcile.ts; RECONCILE_SINCE_BLOCK or the first ledger row).
// No ledger rows or no database: not_run, never a pass.
import type { PublicClient } from "viem";
import { reconcile } from "../packages/shared/src/reconcile.js";
import { buyer, chain, check, done } from "./lib.js";

console.log("=== Judged Test 2: Reconciliation ===\n");
try {
  const r = await reconcile(chain as PublicClient, buyer.address);
  console.log(`blocks ${r.since_block}..${r.latest_block}: ledger ${r.ledger_total_units} units in ${r.ledger_paid_rows} rows, chain ${r.chain_total_units} units in ${r.chain_transfers} transfers`);
  if (r.ledger_paid_rows === 0 && r.chain_transfers === 0) {
    done("reconciliation", "No paid ledger rows or transfers in the window; run the buyer tests first", [], "not_run");
  } else {
    check(r.match, `difference ${r.difference_units} units`);
    check(r.on_chain_not_in_ledger.length === 0, `on chain, not in ledger: ${r.on_chain_not_in_ledger.length}`);
    check(r.in_ledger_not_on_chain.length === 0, `in ledger, not on chain: ${r.in_ledger_not_on_chain.length}`);
    done("reconciliation", `Ledger ${r.ledger_total_units} = chain ${r.chain_total_units} units (${r.chain_transfers} transfers, blocks ${r.since_block}..${r.latest_block}); difference ${r.difference_units}`, []);
  }
} catch (e) {
  done("reconciliation", `Could not reconcile: ${(e as Error).message}`, [], "not_run");
}
