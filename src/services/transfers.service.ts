import { pool } from '../db/pool';
import { CreateTransferInput } from '../types/transfer';

function bodyMatches(transfer: Record<string, unknown>, input: CreateTransferInput): boolean {
  return (
    transfer.from_account_id === input.from_account_id &&
    transfer.to_account_id === input.to_account_id &&
    Number(transfer.amount) === input.amount &&
    transfer.currency === input.currency
  );
}

export async function createTransfer(input: CreateTransferInput) {
  if (input.from_account_id === input.to_account_id) {
    const err = new Error('from_account_id and to_account_id must be different');
    (err as any).statusCode = 400;
    throw err;
  }

  const client = await pool.connect();
  let txStarted = false;

  try {
    // Check for an existing transfer with this key before opening a transaction
    const existing = await client.query('SELECT * FROM transfers WHERE idempotency_key = $1', [
      input.idempotency_key,
    ]);

    if (existing.rows.length > 0) {
      const transfer = existing.rows[0];
      // Same key, different body → conflict
      if (!bodyMatches(transfer, input)) {
        const err = new Error('Idempotency key reused with different parameters');
        (err as any).statusCode = 409;
        throw err;
      }
      // Same key, same body → return original (idempotent)
      return transfer;
    }

    // Insert transfer + entries atomically
    await client.query('BEGIN');
    txStarted = true;

    const transferResult = await client.query(
      `INSERT INTO transfers (idempotency_key, from_account_id, to_account_id, currency, amount, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING *`,
      [
        input.idempotency_key,
        input.from_account_id,
        input.to_account_id,
        input.currency,
        input.amount,
      ],
    );
    const transfer = transferResult.rows[0];

    // Debit the sender (negative amount), credit the receiver (positive amount)
    await client.query(
      `INSERT INTO ledger_entries (transfer_id, account_id, amount, currency)
       VALUES ($1, $2, $3, $4),
              ($1, $5, $6, $4)`,
      [
        transfer.id,
        input.from_account_id,
        -input.amount, // debit
        input.currency,
        input.to_account_id,
        input.amount, // credit
      ],
    );

    await client.query(`UPDATE transfers SET status = 'settled' WHERE id = $1`, [transfer.id]);

    await client.query('COMMIT');
    return { ...transfer, status: 'settled' };
  } catch (err: any) {
    if (txStarted) await client.query('ROLLBACK');
    // Unique constraint violation — a concurrent request won the race on idempotency_key
    if (err.code === '23505') {
      const race = await client.query('SELECT * FROM transfers WHERE idempotency_key = $1', [
        input.idempotency_key,
      ]);
      return race.rows[0];
    }
    if (err.code === '23503') {
      const e = new Error('One or more account IDs do not exist');
      (e as any).statusCode = 404;
      throw e;
    }
    throw err;
  } finally {
    client.release();
  }
}
