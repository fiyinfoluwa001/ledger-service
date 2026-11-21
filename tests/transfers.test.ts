import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { pool } from '../src/db/pool';
import { resetDatabase } from './helpers/reset-db';
import { seedBalance } from './helpers/seed-balance';

// Fixed UUIDs for test accounts so assertions are deterministic
const ACCOUNT_A = '00000000-0000-0000-0000-000000000001';
const ACCOUNT_B = '00000000-0000-0000-0000-000000000002';

const BASE_BODY = {
  idempotency_key: 'test-key-001',
  from_account_id: ACCOUNT_A,
  to_account_id: ACCOUNT_B,
  amount: 1000,
  currency: 'USD',
};

beforeEach(async () => {
  await resetDatabase();
  // Insert two accounts so FK constraints are satisfied
  await pool.query(
    `INSERT INTO accounts (id, name, currency) VALUES ($1, 'Alice', 'USD'), ($2, 'Bob', 'USD')`,
    [ACCOUNT_A, ACCOUNT_B],
  );
  await seedBalance(ACCOUNT_A, 100_000, 'USD');
});

describe('POST /transfers', () => {
  it('creates a transfer and exactly two ledger entries that sum to zero', async () => {
    const res = await request(app).post('/transfers').send(BASE_BODY);

    expect(res.status).toBe(200);
    expect(res.body.idempotency_key).toBe(BASE_BODY.idempotency_key);
    expect(res.body.status).toBe('settled');
    expect(Number(res.body.amount)).toBe(BASE_BODY.amount);

    // Verify exactly two entries were written
    const entries = await pool.query('SELECT * FROM ledger_entries WHERE transfer_id = $1', [
      res.body.id,
    ]);
    expect(entries.rows).toHaveLength(2);

    // Verify the two entries sum to zero
    type Row = { amount: string; account_id: string };
    const total = entries.rows.reduce((sum: number, e: Row) => sum + Number(e.amount), 0);
    expect(total).toBe(0);

    // Verify debit and credit are assigned to the right accounts
    const debit = entries.rows.find((e: Row) => e.account_id === ACCOUNT_A);
    const credit = entries.rows.find((e: Row) => e.account_id === ACCOUNT_B);
    expect(Number(debit?.amount)).toBe(-1000);
    expect(Number(credit?.amount)).toBe(1000);
  });

  it('returns the original transfer when the same key and body are sent twice (idempotent)', async () => {
    const first = await request(app).post('/transfers').send(BASE_BODY);
    const second = await request(app).post('/transfers').send(BASE_BODY);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);

    // Only one set of entries should exist
    const entries = await pool.query('SELECT * FROM ledger_entries WHERE transfer_id = $1', [
      first.body.id,
    ]);
    expect(entries.rows).toHaveLength(2);
  });

  it('returns 409 when the same key is reused with a different amount', async () => {
    await request(app).post('/transfers').send(BASE_BODY);

    const res = await request(app)
      .post('/transfers')
      .send({ ...BASE_BODY, amount: 9999 });

    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/idempotency key reused/i);
  });

  it('returns 409 when the same key is reused with different accounts', async () => {
    await request(app).post('/transfers').send(BASE_BODY);

    const res = await request(app)
      .post('/transfers')
      .send({ ...BASE_BODY, from_account_id: ACCOUNT_B, to_account_id: ACCOUNT_A });

    expect(res.status).toBe(409);
  });

  it('returns 400 when from_account_id equals to_account_id', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ ...BASE_BODY, to_account_id: ACCOUNT_A });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/must be different/i);
  });

  it('returns 404 when an account ID does not exist', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ ...BASE_BODY, from_account_id: '00000000-0000-0000-0000-000000000099' });

    expect(res.status).toBe(404);
  });

  it('returns 400 for a negative amount', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ ...BASE_BODY, amount: -500 });

    expect(res.status).toBe(400);
  });

  it('returns 400 for a zero amount', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ ...BASE_BODY, amount: 0 });

    expect(res.status).toBe(400);
  });

  it('returns 400 for a missing idempotency_key', async () => {
    const { idempotency_key: _, ...body } = BASE_BODY;
    const res = await request(app).post('/transfers').send(body);

    expect(res.status).toBe(400);
  });

  it('returns 400 for an invalid currency (not 3 chars)', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({ ...BASE_BODY, currency: 'USDD' });

    expect(res.status).toBe(400);
  });
  it('leaves no transfer or ledger rows when the transfer fails', async () => {
    const key = 'rollback-test-key';
    // ACCOUNT_B has no seeded balance — this transfer must fail with 422
    const res = await request(app)
      .post('/transfers')
      .send({
        ...BASE_BODY,
        idempotency_key: key,
        from_account_id: ACCOUNT_B,
        to_account_id: ACCOUNT_A,
      });
    expect(res.status).toBe(422);

    // No transfer row should exist for this key
    const transfers = await pool.query('SELECT * FROM transfers WHERE idempotency_key = $1', [key]);
    expect(transfers.rows).toHaveLength(0);
  });
  it('handles concurrent transfers without lost updates', async () => {
    const CONCURRENCY = 20;
    const TRANSFER_AMOUNT = 100;

    // Record balance before concurrent transfers (beforeEach already seeded 100_000)
    const startRes = await request(app).get(`/accounts/${ACCOUNT_A}/balance`);
    const startBalance = Number(startRes.body.balance);

    const results = await Promise.all(
      Array.from({ length: CONCURRENCY }, (_, i) =>
        request(app)
          .post('/transfers')
          .send({
            idempotency_key: `concurrent-${i}`,
            from_account_id: ACCOUNT_A,
            to_account_id: ACCOUNT_B,
            amount: TRANSFER_AMOUNT,
            currency: 'USD',
          }),
      ),
    );
    const succeeded = results.filter((r) => r.status === 200).length;
    const failed = results.filter((r) => r.status === 422).length;
    expect(succeeded + failed).toBe(CONCURRENCY);

    const endRes = await request(app).get(`/accounts/${ACCOUNT_A}/balance`);
    expect(Number(endRes.body.balance)).toBe(startBalance - succeeded * TRANSFER_AMOUNT);
  });
  it('returns 422 when the transfer currency does not match the account currency', async () => {
    const ACCOUNT_C = '00000000-0000-0000-0000-000000000003';
    await pool.query(`INSERT INTO accounts (id, name, currency) VALUES ($1, 'Charlie', 'EUR')`, [
      ACCOUNT_C,
    ]);
    const res = await request(app)
      .post('/transfers')
      .send({
        ...BASE_BODY,
        to_account_id: ACCOUNT_C,
        currency: 'USD',
      });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/currency mismatch/i);
  });
});
