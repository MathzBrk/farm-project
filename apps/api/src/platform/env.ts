import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.url(),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim())),
  BODY_LIMIT: z.string().default('100kb'),
  /** Where the family opens the app. The links of the access script start with it. */
  APP_URL: z
    .url({ protocol: /^https?$/ })
    .default('http://localhost:5173')
    .transform((value) => value.replace(/\/+$/, '')),
});

export type Env = z.infer<typeof EnvSchema>;

/** Validates the environment, throwing one error that lists every invalid variable. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
