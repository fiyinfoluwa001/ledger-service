import 'dotenv/config';
import { app } from './app';
import { config } from './lib/config';
import { pool } from './db/pool';

const server = app.listen(config.PORT, () => {
  console.log(`Server listening on port ${config.PORT} [${config.NODE_ENV}]`);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM received — shutting down gracefully');
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
});
