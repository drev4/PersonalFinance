import { describe, expect, it } from 'vitest';
import { parseEnv } from '../env.js';

const base = {
  MONGO_URI: 'mongodb://localhost/test',
  REDIS_URL: 'redis://localhost',
  JWT_SECRET: 'a',
  JWT_REFRESH_SECRET: 'b',
  ENCRYPTION_KEY: 'f'.repeat(64),
};

describe('parseEnv()', () => {
  it.each([
    ['false', false],
    ['0', false],
    ['true', true],
    ['1', true],
    ['', true],
  ])('reads ENABLE_JOBS=%j as %s', (value, expected) => {
    expect(parseEnv({ ...base, ENABLE_JOBS: value }).data?.ENABLE_JOBS).toBe(expected);
  });

  it('treats empty optional values as unset', () => {
    const result = parseEnv({ ...base, FRONTEND_URL: '', CMC_API_KEY: '' });
    expect(result.success).toBe(true);
    expect(result.data?.FRONTEND_URL).toBeUndefined();
  });

  it('rejects a malformed encryption key and missing required values', () => {
    expect(parseEnv({ ...base, ENCRYPTION_KEY: 'short' }).success).toBe(false);
    expect(parseEnv({ ...base, MONGO_URI: '' }).success).toBe(false);
  });
});
