# Ledger Service

A double-entry ledger service built in TypeScript and Postgres with idempotent transfers and concurrency-safe balances.

---

## Problem

Payment systems that store a single balance per account have a class of bugs that are hard to detect: a failed network call can debit one account without crediting the other, leaving money missing with no audit trail. Double-entry bookkeeping solves this by requiring every transaction to produce two ledger entries — one debit and one credit — that always sum to zero. The balance of any account is then derived by summing its entries, not stored directly, so the data cannot silently become inconsistent.

This service exposes a small HTTP API for creating transfers between accounts. It enforces the double-entry invariant at the database level and uses PostgreSQL advisory locks to make concurrent transfers from the same account safe without over-serialising reads.

---

## Design

### Data model

```
accounts            transfers                  ledger_entries
─────────────       ──────────────────────     ──────────────────────────────
id (uuid PK)        id (uuid PK)               id (uuid PK)
name (text)         idempotency_key (unique)   transfer_id → transfers.id
currency (text)     from_account_id → acc      account_id  → accounts.id
                    to_account_id   → acc      amount (bigint, can be negative)
                    currency (text)            currency (text)
                    amount (bigint)            created_at
                    status (pending|settled)
                    created_at
```

A **transfer** records the intent. Two **ledger entries** record the effect: a negative amount on the sender and a positive amount on the receiver. Balance is always `SUM(ledger_entries.amount) WHERE account_id = ?` — never stored.

### Happy-path transfer sequence

```
Client                 API                    Postgres
  │                     │                        │
  │  POST /transfers    │                        │
  │────────────────────>│                        │
  │                     │  SELECT idempotency    │
  │                     │───────────────────────>│
  │                     │  (not found)           │
  │                     │<───────────────────────│
  │                     │  BEGIN                 │
  │                     │───────────────────────>│
  │                     │  SELECT accounts       │
  │                     │  (existence + currency)│
  │                     │───────────────────────>│
  │                     │  pg_advisory_xact_lock │
  │                     │  (both accounts,       │
  │                     │   sorted order)        │
  │                     │───────────────────────>│
  │                     │  SUM(entries) balance  │
  │                     │───────────────────────>│
  │                     │  INSERT transfer       │
  │                     │───────────────────────>│
  │                     │  INSERT ledger_entries │
  │                     │  (debit + credit)      │
  │                     │───────────────────────>│
  │                     │  UPDATE transfer       │
  │                     │  status → settled      │
  │                     │───────────────────────>│
  │                     │  COMMIT                │
  │                     │───────────────────────>│
  │  200 transfer body  │                        │
  │<────────────────────│                        │
```

### Idempotency

Every `POST /transfers` requires an `idempotency_key`. Before opening a transaction the service checks whether that key already exists. If it does and the body matches, the original transfer is returned. If the body differs, the request is rejected with 409. A unique index on `idempotency_key` also catches the race where two identical requests arrive simultaneously — only one INSERT wins, the other catches the `23505` error and reads the winning row.

### Concurrency safety

Advisory locks (`pg_advisory_xact_lock`) are acquired on both account IDs inside the transaction, always in sorted order. Sorted order prevents deadlock when two concurrent transfers involve the same pair of accounts in opposite directions. The balance check happens under the lock, so two concurrent debits from the same account cannot both see sufficient funds.

---

## How to run

### Prerequisites

- Docker and Docker Compose
- Node.js 20+ (`nvm use`)
- npm

### One command (from a clean clone)

```bash
docker compose up -d && npm install && npm run db:up && npm run dev
```

The server starts on `http://localhost:3000`. Verify with:

```bash
curl http://localhost:3000/health
```

### Step by step

```bash
# 1. Start Postgres
docker compose up -d

# 2. Install dependencies
npm install

# 3. Apply migrations
npm run db:up

# 4. Start the dev server
npm run dev
```

### Running tests

```bash
npm test
```

Tests use the `postgres_test` container on port 5433 (`TEST_DATABASE_URL`).

---

## API

### `POST /transfers`

Create a transfer between two accounts.

```bash
curl -X POST http://localhost:3000/transfers \
  -H 'Content-Type: application/json' \
  -d '{
    "idempotency_key": "pay-001",
    "from_account_id": "<uuid>",
    "to_account_id": "<uuid>",
    "amount": 5000,
    "currency": "USD"
  }'
```

Replay the same request — same key, same body — and you get the original transfer back unchanged.

### `GET /accounts/:id/balance`

```bash
curl http://localhost:3000/accounts/<uuid>/balance
# { "account_id": "...", "balance": "5000" }
```

### `GET /accounts/:id/history`

```bash
curl http://localhost:3000/accounts/<uuid>/history
# { "account_id": "...", "entries": [ ... ] }
```

---

## Failure scenarios

| Scenario | Behaviour |
|---|---|
| Transfer fails mid-way (crash after INSERT transfers but before INSERT ledger_entries) | ROLLBACK undoes the transfer row — no partial state |
| Same idempotency key, same body, replayed | 200 with the original transfer — exactly one set of entries |
| Same idempotency key, different body | 409 Conflict |
| Concurrent transfers from the same account | Advisory locks serialise the balance check — no double-spend |
| Insufficient funds | 422 Unprocessable Entity |
| Unknown account ID | 404 Not Found |
| Currency mismatch between accounts and transfer | 422 Unprocessable Entity |
| Self-transfer | 400 Bad Request |

---

## Reconciliation

A reconciliation script checks every settled transfer's ledger entries and flags any that do not sum to zero, plus any orphaned entries.

```bash
npm run reconcile
```

To test it, corrupt a row manually and re-run:

```bash
# Connect to the dev DB
docker compose exec postgres psql -U ledger -d ledger_dev

-- corrupt one entry
UPDATE ledger_entries SET amount = amount + 1 WHERE id = (SELECT id FROM ledger_entries LIMIT 1);
\q

# Should now report a failure
npm run reconcile
```

---

## Migrations

Migration files live in `migrations/` and are named `YYYYMMDDHHMMSS_<description>.js`.

```bash
# Create a new migration
npm run db:create -- <name>

# Apply all pending
npm run db:up

# Roll back one
npm run db:down

# Roll back N
npm run db:down -- --count 3
```

---

## What I measured

Concurrency test: 20 parallel transfers from one account completed in ~2 s on a standard development laptop. All 20 succeeded (account was seeded with sufficient funds) and the final balance was exact — no lost updates.

> Fill in: `wrk -t4 -c20 -d10s -s bench.lua http://localhost:3000/transfers` for p99 latency and transfers/sec on your hardware.

---

## What I would do next

- **Pagination** on `GET /accounts/:id/history` — unbounded result sets are a production hazard.
- **Account creation endpoint** — currently accounts must be inserted directly into the DB.
- **Multi-currency support** — allow transfers between different-currency accounts with an explicit exchange rate recorded on the transfer.
- **Scheduled reconciliation** — run the reconciliation job on a cron and alert on failures rather than requiring a manual run.
- **Connection pooling metrics** — expose pool size, idle connections and wait time via the health endpoint.
- **Rate limiting** — per-account transfer rate to prevent runaway scripts.
