import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  JWT_REFRESH_SECRET: z.string().min(1, 'JWT_REFRESH_SECRET is required'),
  // AES-256-GCM needs exactly 32 bytes; a malformed key would otherwise only fail on first use.
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be 64 hex characters (openssl rand -hex 32)'),
  // Optional in development (CORS whitelist falls back to localhost dev servers).
  // Required in production — enforced in the post-parse guard below.
  FRONTEND_URL: z.string().url('FRONTEND_URL must be a valid URL').optional(),
  BINANCE_API_KEY: z.string().optional(),
  BINANCE_API_SECRET: z.string().optional(),
  CMC_API_KEY: z.string().optional(),
  FINNHUB_API_KEY: z.string().optional(),
  PLAID_CLIENT_ID: z.string().optional(),
  PLAID_SECRET: z.string().optional(),
  PLAID_ENVIRONMENT: z.enum(['sandbox', 'development', 'production']).optional(),
  // Base URL for links in emails; falls back to FRONTEND_URL, then the Vite dev server.
  APP_BASE_URL: z.string().url('APP_BASE_URL must be a valid URL').optional(),
  // Without an API key emails are not sent (they are only logged in development).
  RESEND_API_KEY: z.string().optional(),
  // Enable background jobs (cron tasks and BullMQ workers).
  // Not z.coerce.boolean(): that turns the string "false" into true.
  ENABLE_JOBS: z
    .enum(['true', 'false', '1', '0'])
    .default('true')
    .transform((v) => v === 'true' || v === '1'),
});

export type Env = z.infer<typeof EnvSchema>;

/** `KEY=` lines in a .env file arrive as empty strings; treat them as unset. */
function withoutEmptyValues(source: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ''));
}

// Using console below is acceptable — the logger depends on a valid env and we
// are exiting immediately afterwards.
function exitWithErrors(title: string, errors: string[]): never {
  console.error(title);
  for (const msg of errors) console.error(`  - ${msg}`);
  process.exit(1);
}

/** Production boots MUST ship with long, high-entropy secrets; dev and CI may not. */
function productionErrors(parsedEnv: Env): string[] {
  if (parsedEnv.NODE_ENV !== 'production') return [];

  const errors: string[] = [];
  if (parsedEnv.JWT_SECRET.length < 64) {
    errors.push('JWT_SECRET must be at least 64 chars in production');
  }
  if (parsedEnv.JWT_REFRESH_SECRET.length < 64) {
    errors.push('JWT_REFRESH_SECRET must be at least 64 chars in production');
  }
  if (parsedEnv.JWT_SECRET === parsedEnv.JWT_REFRESH_SECRET) {
    errors.push('JWT_SECRET and JWT_REFRESH_SECRET must be different in production');
  }
  if (parsedEnv.FRONTEND_URL === undefined) {
    errors.push('FRONTEND_URL must be set in production (used for CORS whitelist)');
  }
  return errors;
}

export function parseEnv(source: NodeJS.ProcessEnv): z.ZodSafeParseResult<Env> {
  return EnvSchema.safeParse(withoutEmptyValues(source));
}

let env: Env | null = null;

function loadEnv(): Env {
  if (env !== null) return env;

  const parsed = parseEnv(process.env);
  if (!parsed.success) {
    exitWithErrors(
      'Invalid environment variables (see packages/api/.env.example):',
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }

  const errors = productionErrors(parsed.data);
  if (errors.length > 0) {
    exitWithErrors('Production environment validation failed:', errors);
  }

  env = parsed.data;
  return env;
}

// Proxy so the env is loaded and validated on first access, not on import.
export default new Proxy({} as Env, {
  get(_target, prop) {
    return loadEnv()[prop as keyof Env];
  },
});
