// Ledger and payment-intent persistence. `Store` is an interface so unit tests can use memory.
import { db } from "@agent/shared/db";

export type LedgerStatus = "paid" | "paid_output_rejected" | "refused" | "failed_not_charged";

export type LedgerRow = {
  buyer: string;
  service_id: string;
  service_name: string;
  listed_price: string;
  asked_price: string | null;
  amount_paid: string;
  tx_hash: string | null;
  status: LedgerStatus;
  latency_ms: number | null;
  reason: string | null;
};

export type Intent = {
  run_id: string;
  service_id: string;
  service_name: string;
  listed_price: string;
  payer: string;
  pay_to: string;
  nonce: string;
  value: string;
  valid_before: number;
};

export type IntentState = "pending" | "paid" | "not_charged";

export interface Store {
  insertLedger(row: LedgerRow): Promise<string>;
  updateLedger(id: string, patch: Partial<Pick<LedgerRow, "status" | "amount_paid" | "tx_hash" | "reason">>): Promise<void>;
  insertIntent(i: Intent): Promise<void>;
  resolveIntent(nonce: string, state: IntentState, tx: string | null, ledgerId: string | null): Promise<void>;
  pendingIntents(): Promise<(Intent & { ledger_id: string | null })[]>;
}

export const pgStore: Store = {
  async insertLedger(r) {
    const q = await db().query<{ id: string }>(
      `INSERT INTO ledger_entries (buyer, service_id, service_name, listed_price, asked_price, amount_paid, tx_hash, status, latency_ms, reason)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
      [r.buyer, r.service_id, r.service_name, r.listed_price, r.asked_price, r.amount_paid, r.tx_hash, r.status, r.latency_ms, r.reason],
    );
    return q.rows[0].id;
  },
  async updateLedger(id, p) {
    const cols = Object.keys(p) as (keyof typeof p)[];
    if (!cols.length) return;
    await db().query(
      `UPDATE ledger_entries SET ${cols.map((c, i) => `${c} = $${i + 2}`).join(", ")} WHERE id = $1`,
      [id, ...cols.map((c) => p[c])],
    );
  },
  async insertIntent(i) {
    await db().query(
      `INSERT INTO payment_intents (run_id, service_id, service_name, listed_price, payer, pay_to, nonce, value, valid_before)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [i.run_id, i.service_id, i.service_name, i.listed_price, i.payer, i.pay_to, i.nonce, i.value, i.valid_before],
    );
  },
  async resolveIntent(nonce, state, tx, ledgerId) {
    await db().query(
      `UPDATE payment_intents SET state = $2, tx_hash = COALESCE($3, tx_hash), ledger_id = COALESCE($4::uuid, ledger_id) WHERE nonce = $1`,
      [nonce, state, tx, ledgerId],
    );
  },
  async pendingIntents() {
    const q = await db().query(
      `SELECT run_id, service_id, service_name, listed_price, payer, pay_to, nonce, value, valid_before::text AS valid_before, ledger_id
       FROM payment_intents WHERE state = 'pending' ORDER BY id`,
    );
    return q.rows.map((r) => ({ ...r, valid_before: Number(r.valid_before) }));
  },
};

/** In-memory store for unit tests. */
export function memoryStore() {
  const ledger = new Map<string, LedgerRow>();
  const intents = new Map<string, Intent & { state: IntentState; tx: string | null; ledger_id: string | null }>();
  let n = 0;
  const s: Store & { ledger: typeof ledger; intents: typeof intents } = {
    ledger,
    intents,
    async insertLedger(r) {
      const id = `row-${++n}`;
      ledger.set(id, { ...r });
      return id;
    },
    async updateLedger(id, p) {
      Object.assign(ledger.get(id)!, p);
    },
    async insertIntent(i) {
      if (intents.has(i.nonce)) throw new Error("duplicate nonce");
      intents.set(i.nonce, { ...i, state: "pending", tx: null, ledger_id: null });
    },
    async resolveIntent(nonce, state, tx, ledgerId) {
      const i = intents.get(nonce)!;
      i.state = state;
      i.tx = tx ?? i.tx;
      i.ledger_id = ledgerId ?? i.ledger_id;
    },
    async pendingIntents() {
      return [...intents.values()].filter((i) => i.state === "pending");
    },
  };
  return s;
}
