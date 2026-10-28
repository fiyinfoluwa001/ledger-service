import { defineConfig } from 'vitest/config';
import dotenv from 'dotenv';

// Load .env before any test module imports src/lib/config, which reads process.env eagerly.
dotenv.config();

export default defineConfig({
  test: {
    setupFiles: ['tests/setup.ts'],
    environment: 'node',
    env: {
      NODE_ENV: 'test',
    },
  },
});
