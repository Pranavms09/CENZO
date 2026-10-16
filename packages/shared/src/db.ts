// Tiny Postgres layer: one pool, ordered idempotent migrations.
import pg from "pg";

let pool: pg.Pool | undefined;

export function db(): pg.Pool {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("missing env DATABASE_URL");
    // Render Postgres needs TLS; local docker does not.
    pool = new pg.Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1/.test(url) ? false : { rejectUnauthorized: false } });
  }
  return pool;
}

// Append only. Never edit an applied migration; add a new one.
const MIGRATIONS: string[] = [
  `CREATE TABLE payment_claims (
     id         BIGSERIAL PRIMARY KEY,
     sig_hash   TEXT NOT NULL UNIQUE,          -- sha256 of the raw PAYMENT-SIGNATURE header
     auth_key   TEXT UNIQUE,                   -- network:payer:nonce of the EIP-3009 authorisation; NULL if undecodable
     seller_id  TEXT NOT NULL,
     route      TEXT NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE services (
     id           TEXT PRIMARY KEY,
     name         TEXT NOT NULL,
     category     TEXT NOT NULL CHECK (category IN ('data', 'inference', 'scraping')),
     endpoint_url TEXT NOT NULL UNIQUE,
     method       TEXT NOT NULL CHECK (method IN ('GET', 'POST')),
     price_units  NUMERIC(78,0) NOT NULL CHECK (price_units > 0 AND price_units <= 100000),
     asset        TEXT NOT NULL,
     network      TEXT NOT NULL,
     pay_to       TEXT NOT NULL,
     input_schema JSONB NOT NULL,
     output_schema JSONB NOT NULL,
     description  TEXT NOT NULL DEFAULT '',
     created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
   );
   CREATE TABLE ledger_entries (
     id           BIGSERIAL PRIMARY KEY,
     created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
     buyer        TEXT NOT NULL,
     service_id   TEXT NOT NULL,
     service_name TEXT NOT NULL,
     listed_price NUMERIC(78,0) NOT NULL,
     asked_price  NUMERIC(78,0) NOT NULL,
     amount_paid  NUMERIC(78,0) NOT NULL,
     tx_hash      TEXT,
     explorer_url TEXT,
     status       TEXT NOT NULL CHECK (status IN ('paid', 'paid_output_rejected', 'refused', 'failed_not_charged')),
     latency_ms   INT NOT NULL DEFAULT 0,
     reason       TEXT
   );
   CREATE INDEX IF NOT EXISTS idx_ledger_entries_service_id ON ledger_entries (service_id);
   CREATE INDEX IF NOT EXISTS idx_ledger_entries_buyer ON ledger_entries (buyer);
   CREATE INDEX IF NOT EXISTS idx_ledger_entries_status ON ledger_entries (status);`,
];

export async function migrate(): Promise<void> {
  const c = await db().connect();
  try {
    // Advisory lock: several services may start at once against one database.
    await c.query("SELECT pg_advisory_lock(402402)");
    await c.query("CREATE TABLE IF NOT EXISTS schema_migrations (version INT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())");
    const { rows } = await c.query<{ v: number | null }>("SELECT max(version) AS v FROM schema_migrations");
    for (let v = (rows[0].v ?? 0) + 1; v <= MIGRATIONS.length; v++) {
      await c.query("BEGIN");
      try {
        await c.query(MIGRATIONS[v - 1]);
        await c.query("INSERT INTO schema_migrations (version) VALUES ($1)", [v]);
        await c.query("COMMIT");
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      }
    }
  } finally {
    await c.query("SELECT pg_advisory_unlock(402402)").catch(() => {});
    c.release();
  }
}

/** Atomically claim a payment authorisation. Returns false if it was already claimed. */
export async function claimPayment(c: { sigHash: string; authKey: string | null; sellerId: string; route: string }): Promise<boolean> {
  const r = await db().query(
    `INSERT INTO payment_claims (sig_hash, auth_key, seller_id, route) VALUES ($1, $2, $3, $4)
     ON CONFLICT DO NOTHING RETURNING id`,
    [c.sigHash, c.authKey, c.sellerId, c.route],
  );
  return r.rowCount === 1;
}

export interface LedgerEntryInput {
  buyer: string;
  serviceId: string;
  serviceName: string;
  listedPrice: string;
  askedPrice: string;
  amountPaid: string;
  txHash?: string | null;
  explorerUrl?: string | null;
  status: 'paid' | 'paid_output_rejected' | 'refused' | 'failed_not_charged';
  latencyMs: number;
  reason?: string | null;
}

export async function insertLedgerEntry(entry: LedgerEntryInput): Promise<number> {
  const r = await db().query(
    `INSERT INTO ledger_entries (buyer, service_id, service_name, listed_price, asked_price, amount_paid, tx_hash, explorer_url, status, latency_ms, reason)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id`,
    [
      entry.buyer,
      entry.serviceId,
      entry.serviceName,
      entry.listedPrice,
      entry.askedPrice,
      entry.amountPaid,
      entry.txHash ?? null,
      entry.explorerUrl ?? null,
      entry.status,
      entry.latencyMs,
      entry.reason ?? null,
    ],
  );
  return Number(r.rows[0].id);
}

