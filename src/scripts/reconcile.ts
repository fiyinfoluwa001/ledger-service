import { pool } from '../db/pool';

type FailureKind = 'ENTRIES_SUM_NONZERO' | 'ORPHANED_ENTRY';

interface Failure {
  kind: FailureKind;
  transferId?: string;
  entryId?: string;
  actual: number;
}

async function reconcile(): Promise<void> {
  const failures: Failure[] = [];

  // 1. Every settled transfer's two entries must sum to zero.
  const transfers = await pool.query<{ id: string }>(
    `SELECT id FROM transfers WHERE status = 'settled'`,
  );

  for (const { id } of transfers.rows) {
    const { rows } = await pool.query<{ total: string }>(
      `SELECT COALESCE(SUM(amount), 0)::bigint AS total
         FROM ledger_entries WHERE transfer_id = $1`,
      [id],
    );
    const total = Number(rows[0].total);
    if (total !== 0) {
      failures.push({ kind: 'ENTRIES_SUM_NONZERO', transferId: id, actual: total });
    }
  }

  // 2. No ledger entry should reference a non-existent transfer.
  const orphans = await pool.query<{ id: string; transfer_id: string }>(
    `SELECT le.id, le.transfer_id
       FROM ledger_entries le
       LEFT JOIN transfers t ON le.transfer_id = t.id
       WHERE t.id IS NULL`,
  );
  for (const row of orphans.rows) {
    failures.push({ kind: 'ORPHANED_ENTRY', entryId: row.id, actual: 0 });
  }

  // Report
  if (failures.length === 0) {
    console.log(`✓ Reconciliation passed — ${transfers.rows.length} transfer(s) checked, 0 issues.`);
  } else {
    console.error(`✗ Reconciliation found ${failures.length} issue(s):\n`);
    for (const f of failures) {
      if (f.kind === 'ENTRIES_SUM_NONZERO') {
        console.error(`  ENTRIES_SUM_NONZERO  transfer=${f.transferId}  sum=${f.actual}`);
      } else {
        console.error(`  ORPHANED_ENTRY       entry=${f.entryId}`);
      }
    }
    process.exit(1);
  }

  await pool.end();
}

reconcile().catch((err) => {
  console.error('Reconciliation failed with an unexpected error:', err);
  process.exit(1);
});
