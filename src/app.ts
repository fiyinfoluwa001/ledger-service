import express, { NextFunction, Request, Response } from 'express';
import { healthRouter } from './routes/health';
import { transfersRouter } from './routes/transfers';

export const app = express();

app.use(express.json());

app.use('/health', healthRouter);
app.use('/transfers', transfersRouter);

// Four-argument signature is required for Express to recognise this as an error handler.
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Internal Server Error';
  const statusCode = res.statusCode !== 200 ? res.statusCode : 500;
  res.status(statusCode).json({
    status: 'error',
    statusCode,
    message,
  });
});
