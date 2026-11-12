import { pool } from '../../src/db/pool';

export async function seedBalance(accountId: string, amount: number, currency: string) {
  const { rows } = await pool.query(
    `INSERT INTO transfers (idempotency_key, from_account_id, to_account_id, currency, amount, status)
       VALUES ($1, $2, $2, $3, $4, 'settled') RETURNING id`,
    [`seed-${accountId}-${Date.now()}`, accountId, currency, amount],
  );
  await pool.query(
    `INSERT INTO ledger_entries (transfer_id, account_id, amount, currency)
       VALUES ($1, $2, $3, $4)`,
    [rows[0].id, accountId, amount, currency],
  );
}
