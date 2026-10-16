// Startup recovery: intents left 'pending' by a crash are resolved against the chain, and get a ledger row if they had none.
import type { Address, Hex } from "viem";
import { GRACE_MS, type PayDeps } from "./pay.js";

export async function recoverIntents(d: PayDeps): Promise<void> {
  const pending = await d.store.pendingIntents();
  for (const i of pending) {
    const wait = i.valid_before * 1000 + GRACE_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    const used = await d.chain.authorizationUsed(i.payer as Address, i.nonce as Hex);
    let tx: string | null = null;
    if (used) {
      const b = await d.chain.blockNumber();
      tx = await d.chain.findAuthorizationTx(i.payer as Address, i.nonce as Hex, b > 50_000n ? b - 50_000n : 0n).catch(() => null);
    }
    const status = used ? "paid" : "failed_not_charged";
    let ledgerId = i.ledger_id;
    if (ledgerId) await d.store.updateLedger(ledgerId, { status, amount_paid: used ? i.value : "0", tx_hash: tx, reason: "recovered after restart" });
    else ledgerId = await d.store.insertLedger({
      buyer: i.payer, service_id: i.service_id, service_name: i.service_name, listed_price: i.listed_price, asked_price: i.value,
      amount_paid: used ? i.value : "0", tx_hash: tx, status, latency_ms: null, reason: "recovered after restart; output unknown",
    });
    await d.store.resolveIntent(i.nonce, used ? "paid" : "not_charged", tx, ledgerId);
    console.log(`recovered intent run=${i.run_id} service=${i.service_id} ${status} tx=${tx ?? "-"}`);
  }
}
