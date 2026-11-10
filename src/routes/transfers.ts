import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors';
import { createTransfer } from '../services/transfers.service';

export const transfersRouter = Router();

const CreateTransferSchema = z.object({
  idempotency_key: z.string().min(1),
  from_account_id: z.string().uuid(),
  to_account_id: z.string().uuid(),
  amount: z.number().int().positive(),
  currency: z.string().length(3).toUpperCase(),
});

transfersRouter.post('/', async (req, res, next) => {
  try {
    const body = CreateTransferSchema.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ status: 'error', errors: body.error.flatten() });
      return;
    }
    const transfer = await createTransfer(body.data);
    res.status(200).json(transfer);
  } catch (err) {
    if (err instanceof AppError) res.status(err.statusCode);
    next(err);
  }
});
