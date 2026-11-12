import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { pool } from '../src/db/pool';
import { resetDatabase } from './helpers/reset-db';
import { seedBalance } from './helpers/seed-balance';

const ACCOUNT_A = '00000000-0000-0000-0000-000000000001';
const ACCOUNT_B = '00000000-0000-0000-0000-000000000002';

const TRANSFER_BODY = {
  idempotency_key: 'acct-test-001',
  from_account_id: ACCOUNT_A,
  to_account_id: ACCOUNT_B,
  amount: 500,
  currency: 'USD',
};

beforeEach(async () => {
  await resetDatabase();
  await pool.query(
    `INSERT INTO accounts (id, name, currency) VALUES ($1, 'Alice', 'USD'), ($2, 'Bob', 'USD')`,
    [ACCOUNT_A, ACCOUNT_B],
  );
});

// ─── Unit-style: balance with no entries ───────────────────────────────────

describe('GET /accounts/:id/balance', () => {
  it('returns zero balance for an account with no ledger entries', async () => {
    const res = await request(app).get(`/accounts/${ACCOUNT_A}/balance`);

    expect(res.status).toBe(200);
    expect(res.body.account_id).toBe(ACCOUNT_A);
    expect(Number(res.body.balance)).toBe(0);
  });

  it('returns the correct balance after a settled transfer (debit side)', async () => {
    await seedBalance(ACCOUNT_A, 100_000, 'USD');
    await request(app).post('/transfers').send(TRANSFER_BODY);

    const res = await request(app).get(`/accounts/${ACCOUNT_A}/balance`);

    expect(res.status).toBe(200);
    expect(Number(res.body.balance)).toBe(99_500); // debit
  });

  it('returns the correct balance after a settled transfer (credit side)', async () => {
    await seedBalance(ACCOUNT_A, 100_000, 'USD');
    await request(app).post('/transfers').send(TRANSFER_BODY);

    const res = await request(app).get(`/accounts/${ACCOUNT_B}/balance`);

    expect(res.status).toBe(200);
    expect(Number(res.body.balance)).toBe(500); // credit
  });

  it('balances from debit and credit account sum to zero', async () => {
    await seedBalance(ACCOUNT_A, 100_000, 'USD');

    const [beforeA, beforeB] = await Promise.all([
      request(app).get(`/accounts/${ACCOUNT_A}/balance`),
      request(app).get(`/accounts/${ACCOUNT_B}/balance`),
    ]);

    await request(app).post('/transfers').send(TRANSFER_BODY);

    const [afterA, afterB] = await Promise.all([
      request(app).get(`/accounts/${ACCOUNT_A}/balance`),
      request(app).get(`/accounts/${ACCOUNT_B}/balance`),
    ]);

    const delta =
      (Number(afterA.body.balance) - Number(beforeA.body.balance)) +
      (Number(afterB.body.balance) - Number(beforeB.body.balance));
    expect(delta).toBe(0);
  });

  it('accumulates balance correctly across multiple transfers', async () => {
    await seedBalance(ACCOUNT_A, 100_000, 'USD');
    // Transfer 500 from A → B, then 200 from B → A
    await request(app).post('/transfers').send(TRANSFER_BODY);
    await request(app).post('/transfers').send({
      idempotency_key: 'acct-test-002',
      from_account_id: ACCOUNT_B,
      to_account_id: ACCOUNT_A,
      amount: 200,
      currency: 'USD',
    });

    const resA = await request(app).get(`/accounts/${ACCOUNT_A}/balance`);
    const resB = await request(app).get(`/accounts/${ACCOUNT_B}/balance`);

    expect(Number(resA.body.balance)).toBe(99_700); // -500 + 200
    expect(Number(resB.body.balance)).toBe(300); // +500 - 200
  });
});

describe('GET /accounts/:id/history', () => {
  it('returns an empty entries array for a new account', async () => {
    const res = await request(app).get(`/accounts/${ACCOUNT_A}/history`);

    expect(res.status).toBe(200);
    expect(res.body.account_id).toBe(ACCOUNT_A);
    expect(res.body.entries).toHaveLength(0);
  });

  it('returns one entry per transfer the account participated in', async () => {
    // Seed B so the transfer doesn't add a seed entry to ACCOUNT_A's history
    await seedBalance(ACCOUNT_B, 100_000, 'USD');
    await request(app).post('/transfers').send({
      idempotency_key: 'acct-hist-001',
      from_account_id: ACCOUNT_B,
      to_account_id: ACCOUNT_A,
      amount: 500,
      currency: 'USD',
    });

    const res = await request(app).get(`/accounts/${ACCOUNT_A}/history`);

    expect(res.status).toBe(200);
    expect(res.body.entries).toHaveLength(1);
  });

  it('each history entry includes transfer metadata', async () => {
    await seedBalance(ACCOUNT_B, 100_000, 'USD');
    const inboundTransfer = {
      idempotency_key: 'acct-hist-002',
      from_account_id: ACCOUNT_B,
      to_account_id: ACCOUNT_A,
      amount: 500,
      currency: 'USD',
    };
    await request(app).post('/transfers').send(inboundTransfer);

    const res = await request(app).get(`/accounts/${ACCOUNT_A}/history`);
    const entry = res.body.entries[0];

    expect(entry).toHaveProperty('transfer_id');
    expect(entry).toHaveProperty('status', 'settled');
    expect(entry).toHaveProperty('idempotency_key', inboundTransfer.idempotency_key);
    expect(entry).toHaveProperty('amount');
    expect(entry).toHaveProperty('currency', 'USD');
  });

  it('returns entries newest-first', async () => {
    // Seed A; after A→B transfer, B will have 500 — enough to send 100 back
    await seedBalance(ACCOUNT_A, 100_000, 'USD');
    await request(app).post('/transfers').send(TRANSFER_BODY);
    await request(app).post('/transfers').send({
      idempotency_key: 'acct-test-003',
      from_account_id: ACCOUNT_B,
      to_account_id: ACCOUNT_A,
      amount: 100,
      currency: 'USD',
    });

    const res = await request(app).get(`/accounts/${ACCOUNT_A}/history`);
    const dates = res.body.entries.map((e: { created_at: string }) =>
      new Date(e.created_at).getTime(),
    );
    const isSorted = dates.every((d: number, i: number) => i === 0 || dates[i - 1] >= d);

    expect(isSorted).toBe(true);
  });
});
