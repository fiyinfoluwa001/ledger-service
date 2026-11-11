import { defineConfig } from 'vitest/config';
import dotenv from 'dotenv';

// Load .env before any test module imports src/lib/config, which reads process.env eagerly.
dotenv.config();

export default defineConfig({
  test: {
    setupFiles: ['tests/setup.ts'],
    environment: 'node',
    fileParallelism: false, // test files share one DB — must run serially
    env: {
      NODE_ENV: 'test',
    },
  },
});
