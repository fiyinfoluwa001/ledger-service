export interface CreateTransferInput {
  idempotency_key: string;
  from_account_id: string;
  to_account_id: string;
  amount: number;
  currency: string;
}
