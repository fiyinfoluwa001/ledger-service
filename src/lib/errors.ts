export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function isPgError(err: unknown): err is Error & { code: string } {
  return err instanceof Error && 'code' in err;
}
