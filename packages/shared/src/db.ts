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
  // Shared with the registry (docs/API_CONTRACT.md, section 6 of the Phase 3 brief). IF NOT EXISTS so a twin migration from the registry branch is harmless.
  `CREATE TABLE IF NOT EXISTS ledger_entries (
     id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
     buyer        TEXT NOT NULL,
     service_id   TEXT NOT NULL,
     service_name TEXT NOT NULL,
     listed_price TEXT NOT NULL,                -- integer USDC base units
     asked_price  TEXT,                         -- NULL if no valid 402 was received
     amount_paid  TEXT NOT NULL DEFAULT '0',
     tx_hash      TEXT,
     status       TEXT NOT NULL CHECK (status IN ('paid','paid_output_rejected','refused','failed_not_charged')),
     latency_ms   INTEGER,
     reason       TEXT
   )`,
  // Buyer only: every signed authorisation, written BEFORE the paid request so a crash cannot lose a payment.
  `CREATE TABLE IF NOT EXISTS payment_intents (
     id           BIGSERIAL PRIMARY KEY,
     created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
     run_id       TEXT NOT NULL,
     service_id   TEXT NOT NULL,
     service_name TEXT NOT NULL,
     listed_price TEXT NOT NULL,
     payer        TEXT NOT NULL,
     pay_to       TEXT NOT NULL,
     nonce        TEXT NOT NULL UNIQUE,         -- EIP-3009 nonce (bytes32 hex)
     value        TEXT NOT NULL,
     valid_before BIGINT NOT NULL,              -- unix seconds
     state        TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','paid','not_charged')),
     tx_hash      TEXT,
     ledger_id    UUID
   )`,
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
