# DB Schema

Postgres 16. Single database shared by all services. Code: `packages/shared/src/db.ts`.

## 1. Connection

- `DATABASE_URL`. Local: `postgres://agent:agent@localhost:5433/agent` (`docker compose up -d`; host port 5433 because 5432 is taken locally).
- One lazy `pg.Pool` per process (`db()`).
- TLS off for `localhost`/`127.0.0.1`, on (`rejectUnauthorized:false`) otherwise, for Render Postgres.

## 2. Migrations

- `MIGRATIONS: string[]` in `db.ts`. Index + 1 = version.
- `migrate()` runs at service start: takes `pg_advisory_lock(402402)` so concurrent services do not race, creates `schema_migrations` if needed, applies each missing migration in its own transaction, records the version, unlocks.
- **Append only.** Never edit or reorder an applied migration; add a new string at the end. A failed migration rolls back and the process exits.
- **Taken versions:** 1 `payment_claims`, 2 `ledger_entries`, 3 `payment_intents` (already on `main`). Teammate B (registry) must not recreate these tables and must use versions 4 and up.

## 3. Tables (built)

### schema_migrations

| Column | Type | Constraints |
|---|---|---|
| version | INT | PRIMARY KEY |
| applied_at | TIMESTAMPTZ | NOT NULL DEFAULT now() |

### payment_claims (migration 1)

One row per payment authorisation ever presented to any seller.

| Column | Type | Constraints | Meaning |
|---|---|---|---|
| id | BIGSERIAL | PRIMARY KEY | |
| sig_hash | TEXT | NOT NULL UNIQUE | sha256 hex of the raw `PAYMENT-SIGNATURE` header |
| auth_key | TEXT | UNIQUE (NULL allowed) | `network:payer:nonce` (lowercase) of the EIP-3009 authorisation; NULL if header undecodable |
| seller_id | TEXT | NOT NULL | `data`, `scraping`, `inference`, `adversarial` |
| route | TEXT | NOT NULL | e.g. `GET /rate`, `POST /summarize` |
| created_at | TIMESTAMPTZ | NOT NULL DEFAULT now() | |

Write path: `claimPayment()`:

```sql
INSERT INTO payment_claims (sig_hash, auth_key, seller_id, route)
VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id
```

One returned row = claim won. Zero = replay (either unique key hit). Two keys because the same signed authorisation could be re-encoded into a different header; the nonce key catches that. Rows are never updated or deleted: a claim stays consumed even when the handler fails or settle fails.

## 4. Registry and buyer tables

Draft only; finalise when implementing. Money columns are `NUMERIC(78,0)` or TEXT integer base units, never float.

### services (registry, owned by Teammate B, draft)

| Column | Type | Notes |
|---|---|---|
| id | TEXT PK | e.g. `fx-rate` |
| seller_id | TEXT | |
| name, description | TEXT | |
| category | TEXT | CHECK in (`data`,`inference`,`scraping`,`product-search`) (migration 5) |
| endpoint | TEXT | full URL incl. path |
| method | TEXT | GET/POST |
| price_units | NUMERIC(78,0) | > 0, ≤ 100000 |
| network, asset, pay_to | TEXT | must match seller `/schema` |
| input_schema, output_schema | JSONB | |

### ledger_entries (migration 2, built)

Shared with the registry; one row per buyer attempt. `id UUID` (gen_random_uuid), `created_at`, `buyer`, `service_id`, `service_name`, `listed_price`, `asked_price` (NULL if no valid 402), `amount_paid` (TEXT units, default '0'), `tx_hash`, `status` CHECK (`paid`,`paid_output_rejected`,`refused`,`failed_not_charged`), `latency_ms`, `reason`. Rows are updated only by a late re-check or crash recovery.

### payment_intents (migration 3, built, buyer only)

Written before every paid request. `run_id`, `service_id`, `service_name`, `listed_price`, `payer`, `pay_to`, `nonce` UNIQUE, `value`, `valid_before` (unix s), `state` (`pending`,`paid`,`not_charged`), `tx_hash`, `ledger_id`. `pending` rows are resolved on buyer start.

Both use `CREATE TABLE IF NOT EXISTS` so a twin migration from the registry branch is harmless; merge order still needs checking.

### Budget

In memory per run (`apps/buyer/src/budget.ts`), not a table: one buyer process owns each run.

### Reputation

Derived view over `ledger`: success rate, median latency, average price per seller. No separate table unless performance requires it.

## 5. Reconciliation invariant

`sum(amount_paid)` over `ledger_entries` for a buyer = sum of USDC `Transfer(from=buyer)` values since the start block. Checked by the planned reconcile script.
