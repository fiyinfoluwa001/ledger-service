# Ledger Service — Specification

## Accounts

An account holds a balance denominated in a single currency.

| Field      | Type        | Notes                    |
|------------|-------------|--------------------------|
| id         | UUID        | Primary key              |
| name       | text        | Human-readable label     |
| currency   | text        | ISO 4217 code, e.g. USD  |
| created_at | timestamptz | Immutable                |

<!-- TODO: add constraints (e.g. currency must be uppercase, balance never goes negative for debit accounts) -->

---

## Transfers

A transfer moves value between exactly two accounts.

| Field           | Type        | Notes                          |
|-----------------|-------------|--------------------------------|
| id              | UUID        | Primary key                    |
| idempotency_key | text        | Unique, supplied by the caller |
| created_at      | timestamptz | Immutable                      |

<!-- TODO: add status (pending / settled / failed), error_message, currency, amount -->

---

## Ledger Entries

Each transfer produces exactly two entries that sum to zero.

| Field       | Type        | Notes                                    |
|-------------|-------------|------------------------------------------|
| id          | UUID        | Primary key                              |
| transfer_id | UUID        | FK → transfers.id                        |
| account_id  | UUID        | FK → accounts.id                         |
| amount      | bigint      | Stored in the smallest currency unit     |
| created_at  | timestamptz | Immutable                                |

Positive amount = credit (money in). Negative amount = debit (money out).

<!-- TODO: add currency column; enforce currency match with account -->

---

## Invariants

1. Every transfer has **exactly two** ledger entries.
2. The two entry amounts **sum to zero**.
3. Entries are **immutable** — no UPDATE or DELETE is ever issued.
4. An `idempotency_key` maps to **at most one** transfer.
5. <!-- TODO: add the currency invariant and any balance-floor rules -->
