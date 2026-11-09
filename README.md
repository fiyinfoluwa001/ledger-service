# Ledger Service

A double-entry ledger service — learning project.

---

## Problem

<!-- What business problem does this solve?
     Why does double-entry bookkeeping matter — what bugs does it prevent?
     Who calls this service and what operations must it support? -->

## Design

<!-- Describe the key data structures: accounts, transfers, ledger entries.
     Why are ledger entries immutable?
     How does the idempotency key prevent duplicate transfers?
     Include a short sequence diagram for a happy-path transfer. -->

## How to run

### Prerequisites

- Docker and Docker Compose
- Node.js 20+ (`nvm use`)
- npm

### 1. Start Postgres

```bash
docker-compose up -d
```

### 2. Configure environment

```bash
cp .env.example .env
# The defaults already match docker-compose.yml — no edits needed for local dev.
```

### 3. Install and migrate

```bash
npm install
npm run db:up
```

### 4. Start the dev server

```bash
npm run dev
```

The server starts on `http://localhost:3000`. Check `GET /health` to verify.

### Running tests

```bash
npm test
```

Tests connect to `TEST_DATABASE_URL` (the `postgres_test` container on port 5433).

---

## Migrations

Migration files live in `migrations/` and are named `YYYYMMDDHHMMSS_<description>.js`.  
The timestamp format matters — files run in ascending order and must always be sorted after all previously run migrations.

### Create a new migration

```bash
npm run db:create -- <name>
# e.g. npm run db:create -- add_index_on_transfers_account_id
# creates migrations/YYYYMMDDHHMMSS_add_index_on_transfers_account_id.js
```

Open the generated file and write your SQL inside `exports.up` and the rollback inside `exports.down`.

### Apply all pending migrations

```bash
npm run db:up
```

### Roll back one migration

```bash
npm run db:down
```

### Roll back N migrations

```bash
npm run db:down -- --count 3
```

---

## Failure scenarios

<!-- List the failure modes you designed for, e.g.:
     - Transfer partially fails mid-way — what state is left in the DB?
     - Same idempotency key replayed — what does the API return?
     - Concurrent transfers from the same account — how are balances protected?
     - Health endpoint when the database is unreachable. -->

## What I measured

<!-- Paste EXPLAIN ANALYSE output, p99 latency, concurrency test results, etc. -->

## What I would do next

<!-- A prioritised list of improvements you'd make given more time. -->
