import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    // Throwaway values so the suite runs on a clean checkout. Databases are
    // in-memory (mongodb-memory-server / ioredis-mock); these URLs are never used.
    env: {
      NODE_ENV: 'test',
      MONGO_URI: 'mongodb://localhost:27017/finanzas_test',
      REDIS_URL: 'redis://localhost:6379',
      JWT_SECRET: 'test-access-secret',
      JWT_REFRESH_SECRET: 'test-refresh-secret',
      ENCRYPTION_KEY: '0123456789abcdef'.repeat(4),
    },
    // Replica-set-enabled mongodb-memory-server instances take longer to
    // start/stop than the 10s default, especially in beforeAll/afterAll.
    hookTimeout: 60000,
    // Ensure CJS packages are properly transformed
    server: {
      deps: {
        inline: ['ioredis-mock'],
      },
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/__tests__/**'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 75,
        statements: 80,
      },
    },
  },
});
