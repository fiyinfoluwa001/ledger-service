# Roadmap

Tick off each milestone as you complete it.

- [x] **Spec** — finish `docs/SPEC.md` with complete field lists, constraints and invariants
- [x] **Schema** — write and apply the initial migration (accounts, transfers, ledger_entries)
- [x] **Create-transfer endpoint** — `POST /transfers` that accepts an idempotency key and writes two entries
- [ ] **Concurrency-safe balances** — choose a locking strategy (SELECT FOR UPDATE, advisory lock, or optimistic); implement and document the trade-offs
- [ ] **Failure-case tests** — duplicate idempotency key, insufficient funds, mid-transfer crash
- [ ] **Reconciliation check** — a script or endpoint that verifies every transfer's entries sum to zero
- [ ] **README and deploy** — fill in all README sections; deploy to a cloud environment of your choice
- [ ] **Write-up** — document design decisions, failure scenarios, query plans and what you measured
