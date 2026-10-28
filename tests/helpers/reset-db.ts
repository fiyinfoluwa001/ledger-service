import { pool } from '../../src/db/pool';

/**
 * Truncates all user-created tables and resets their sequences.
 * Call in beforeEach so each test starts from a clean slate.
 *
 * Add table names here as you create them in migrations, e.g.:
 *   const tables = ['ledger_entries', 'transfers', 'accounts'];
 */
export async function resetDatabase(): Promise<void> {
  const tables: string[] = [
    // TODO: add table names once you write migrations
  ];

  if (tables.length === 0) return;

  await pool.query(
    `TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
}
