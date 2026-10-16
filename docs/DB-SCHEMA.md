# DB Schema

Postgres 16. Migrations in `packages/shared/src/db.ts`, applied by `migrate()` at seller start under advisory lock 402402. Append only; never edit an applied migration.

## schema_migrations
| Column | Type | Notes |
|---|---|---|
| version | INT PK | migration index (1-based) |
| applied_at | TIMESTAMPTZ | default now() |

## payment_claims (migration 1)
| Column | Type | Notes |
|---|---|---|
| id | BIGSERIAL PK | |
| sig_hash | TEXT NOT NULL UNIQUE | sha256 of raw PAYMENT-SIGNATURE header |
| auth_key | TEXT UNIQUE | `network:payer:nonce` of EIP-3009 authorisation; NULL if undecodable |
| seller_id | TEXT NOT NULL | |
| route | TEXT NOT NULL | e.g. `GET /rate` |
| created_at | TIMESTAMPTZ | default now() |

Insert via `claimPayment()` with `ON CONFLICT DO NOTHING`; zero rows = replay. Rows are never deleted.

## Planned
Phase 2: registry (sellers, services) and ledger tables. Not designed yet.
