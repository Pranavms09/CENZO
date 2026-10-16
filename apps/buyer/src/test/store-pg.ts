// Postgres store round trip: migrations apply, ledger insert/update, intent insert/resolve, duplicate nonce refused.
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { db, migrate } from "@agent/shared/db";
import { pgStore } from "../store.js";

await migrate();
let fail = 0;
const check = (ok: boolean, l: string) => { console.log(`${ok ? "PASS" : "FAIL"}  ${l}`); if (!ok) fail++; };
const nonce = "0x" + randomBytes(32).toString("hex");
const id = await pgStore.insertLedger({ buyer: "0xtest", service_id: "t", service_name: "t", listed_price: "1000", asked_price: "1000", amount_paid: "0", tx_hash: null, status: "failed_not_charged", latency_ms: 5, reason: "store test" });
await pgStore.updateLedger(id, { status: "paid", amount_paid: "1000", tx_hash: "0xabc" });
const row = (await db().query("SELECT * FROM ledger_entries WHERE id = $1", [id])).rows[0];
check(row.status === "paid" && row.amount_paid === "1000" && row.tx_hash === "0xabc", "ledger insert + update");
await pgStore.insertIntent({ run_id: "r", service_id: "t", service_name: "t", listed_price: "1000", payer: "0xp", pay_to: "0xq", nonce, value: "1000", valid_before: 1 });
check((await pgStore.pendingIntents()).some((i) => i.nonce === nonce), "intent pending");
await pgStore.resolveIntent(nonce, "paid", "0xabc", id);
check(!(await pgStore.pendingIntents()).some((i) => i.nonce === nonce), "intent resolved");
check(await pgStore.insertIntent({ run_id: "r", service_id: "t", service_name: "t", listed_price: "1000", payer: "0xp", pay_to: "0xq", nonce, value: "1000", valid_before: 1 }).then(() => false, () => true), "duplicate nonce refused");
let bad = false;
try { await db().query("INSERT INTO ledger_entries (buyer, service_id, service_name, listed_price, status) VALUES ('x','x','x','1','bogus')"); } catch { bad = true; }
check(bad, "status CHECK constraint");
await db().query("DELETE FROM ledger_entries WHERE id = $1", [id]);
await db().query("DELETE FROM payment_intents WHERE nonce = $1", [nonce]);
await db().end();
console.log(fail ? `\n${fail} FAILED` : "\nALL CHECKS PASSED");
process.exit(fail ? 1 : 0);
