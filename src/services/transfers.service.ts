import { pool } from '../db/pool';
import { AppError, isPgError } from '../lib/errors';
import { CreateTransferInput } from '../types/transfer';
import { lockAccounts } from '../lib/helpers';

function bodyMatches(transfer: Record<string, unknown>, input: CreateTransferInput): boolean {
  return (
    transfer.from_account_id === input.from_account_id &&
    transfer.to_account_id === input.to_account_id &&
    Number(transfer.amount) === input.amount && // pg returns BIGINT as string
    transfer.currency === input.currency
  );
}

export async function createTransfer(input: CreateTransferInput) {
  if (input.from_account_id === input.to_account_id) {
    throw new AppError(400, 'from_account_id and to_account_id must be different');
  }

  const client = await pool.connect();
  let txStarted = false;

  try {
    // Check for an existing transfer with this key before opening a transaction
    const existing = await client.query('SELECT * FROM transfers WHERE idempotency_key = $1', [
      input.idempotency_key,
    ]);

    if (existing.rows.length > 0) {
      const transfer = existing.rows[0] as Record<string, unknown>;
      if (!bodyMatches(transfer, input)) {
        throw new AppError(409, 'Idempotency key reused with different parameters');
      }
      return transfer;
    }

    await client.query('BEGIN');
    txStarted = true;

    const accountCheck = await client.query(
      `SELECT id, currency FROM accounts WHERE id = ANY($1::uuid[])`,
      [[input.from_account_id, input.to_account_id]],
    );
    if (accountCheck.rows.length < 2) {
      throw new AppError(404, 'One or more account IDs do not exist');
    }

    const mismatch = accountCheck.rows.some((r: { currency: string }) => r.currency !== input.currency);
    if (mismatch) throw new AppError(422, 'Currency mismatch');

    // Acquire advisory locks on both accounts before reading balance.
    // Sorted order prevents deadlock when two transfers involve the same pair.
    await lockAccounts(client, input.from_account_id, input.to_account_id);

    // Check sender has sufficient balance under the lock
    const balanceResult = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::bigint AS balance
       FROM ledger_entries WHERE account_id = $1`,
      [input.from_account_id],
    );
    if (Number(balanceResult.rows[0].balance) < input.amount) {
      throw new AppError(422, 'Insufficient funds');
    }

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
    const transfer = transferResult.rows[0] as Record<string, unknown>;

    // Debit the sender (negative amount), credit the receiver (positive amount)
    await client.query(
      `INSERT INTO ledger_entries (transfer_id, account_id, amount, currency)
       VALUES ($1, $2, $3, $4),
              ($1, $5, $6, $4)`,
      [
        transfer.id,
        input.from_account_id,
        -input.amount,
        input.currency,
        input.to_account_id,
        input.amount,
      ],
    );

    await client.query(`UPDATE transfers SET status = 'settled' WHERE id = $1`, [transfer.id]);
    await client.query('COMMIT');

    return { ...transfer, status: 'settled' };
  } catch (err) {
    if (txStarted) await client.query('ROLLBACK').catch(() => undefined);
    if (err instanceof AppError) throw err;
    if (isPgError(err) && err.code === '23505') {
      // Concurrent request won the race on idempotency_key — return what was inserted
      const race = await client.query('SELECT * FROM transfers WHERE idempotency_key = $1', [
        input.idempotency_key,
      ]);
      return race.rows[0] as Record<string, unknown>;
    }
    if (isPgError(err) && err.code === '23503') {
      throw new AppError(404, 'One or more account IDs do not exist');
    }
    throw err;
  } finally {
    client.release();
  }
}
