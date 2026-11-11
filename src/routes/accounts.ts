import { Router } from 'express';
import { pool } from '../db/pool';

export const accountsRouter = Router();

accountsRouter.get('/:id/balance', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT COALESCE(SUM(amount), 0)::bigint AS balance
         FROM ledger_entries WHERE account_id = $1`,
      [req.params.id],
    );
    res.json({ account_id: req.params.id, balance: result.rows[0].balance });
  } catch (err) {
    next(err);
  }
});

accountsRouter.get('/:id/history', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT le.id, le.amount, le.currency, le.created_at,
                t.id AS transfer_id, t.status, t.idempotency_key
         FROM ledger_entries le
         JOIN transfers t ON le.transfer_id = t.id
         WHERE le.account_id = $1
         ORDER BY le.created_at DESC`,
      [req.params.id],
    );
    res.json({ account_id: req.params.id, entries: result.rows });
  } catch (err) {
    next(err);
  }
});
