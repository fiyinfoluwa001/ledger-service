# Ledger Service — Specification

## Accounts

An account holds a balance denominated in a single currency.

| Field      | Type        | Notes                   |
| ---------- | ----------- | ----------------------- |
| id         | UUID        | Primary key             |
| name       | text        | Human-readable label    |
| currency   | text        | ISO 4217 code, e.g. USD |
| created_at | timestamptz | Immutable               |

### Constraints

- Currency must be UPPERCASE
- Balance never goes negative
- An account's balance = sum of all credit entries - sum of all it's debit entries (derived, never stored)

---

## Transfers

A transfer moves value between exactly two accounts.

| Field           | Type        | Notes                              |
| --------------- | ----------- | ---------------------------------- |
| id              | UUID        | Primary key                        |
| idempotency_key | text        | Unique, supplied by the caller     |
| created_at      | timestamptz | Immutable                          |
| status          | text        | pending, settled, failed, refunded |
| error_message   | text        | nullable: set on failed            |
| currency        | text        | ISO 4217 code, e.g. NGN            |
| amount          | bigint      | Total amount of the transfer       |

### Constraints

- status: pending , settled, failed, refunded
- error_message: show error message when txn is failed
- Every transfer should have exactly two ledger entries

### Note

- Accounts involved in a transfer are only discoverable by joining through ledger_entries, this is correct since I'm designing a double entry ledger

---

## Ledger Entries

Each transfer produces exactly two entries that sum to zero.

| Field       | Type        | Notes                                |
| ----------- | ----------- | ------------------------------------ |
| id          | UUID        | Primary key                          |
| transfer_id | UUID        | FK → transfers.id                    |
| account_id  | UUID        | FK → accounts.id                     |
| amount      | bigint      | Stored in the smallest currency unit |
| created_at  | timestamptz | Immutable                            |
| currency    | text        | ISO 4217 code, e.g GBP               |

Positive amount = credit (money in). Negative amount = debit (money out).

---

## Invariants

1. Every transfer has **exactly two** ledger entries.
2. The two entry amounts **sum to zero**.
3. Entries are **immutable** — no UPDATE or DELETE is ever issued.
4. An `idempotency_key` maps to **at most one** transfer.
5. A currency of both the credit and debit must match the transfer currency
6. No account balance must go negative
