import { PoolClient } from 'pg';
// Derive a stable bigint lock key from a UUID.
// Takes the first 15 hex digits so the value fits safely in a pg bigint.
export function uuidToLockKey(uuid: string): bigint {
  return BigInt('0x' + uuid.replace(/-/g, '').slice(0, 15));
}

// Acquire advisory locks for both accounts in sorted key order to prevent deadlocks.
// pg_advisory_xact_lock is released automatically when the transaction ends.
export async function lockAccounts(client: PoolClient, a: string, b: string) {
  const [low, high] = [uuidToLockKey(a), uuidToLockKey(b)].sort((x, y) => (x < y ? -1 : 1));
  await client.query('SELECT pg_advisory_xact_lock($1), pg_advisory_xact_lock($2)', [low, high]);
}
