import { z } from 'zod';

/** Set all of them or none. Without them, only the photo files stop working. */
export const R2_VARIABLES = [
  'R2_ENDPOINT',
  'R2_BUCKET',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
] as const;

// `.env.example` leaves them empty, which must count as missing.
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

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
  R2_ENDPOINT: optional(z.url({ protocol: /^https?$/ })),
  R2_BUCKET: optional(z.string()),
  R2_ACCESS_KEY_ID: optional(z.string()),
  R2_SECRET_ACCESS_KEY: optional(z.string()),
});

const SettingsSchema = EnvSchema.transform((env, context) => {
  const {
    R2_ENDPOINT: endpoint,
    R2_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    ...settings
  } = env;
  if (endpoint && bucket && accessKeyId && secretAccessKey) {
    return { ...settings, r2: { endpoint, bucket, accessKeyId, secretAccessKey } };
  }

  const missing = R2_VARIABLES.filter((name) => !env[name]);
  if (missing.length < R2_VARIABLES.length) {
    for (const name of missing) {
      context.addIssue({
        code: 'custom',
        path: [name],
        message: 'Set every R2_* variable or none',
      });
    }
  }
  return { ...settings, r2: undefined };
});

export type Env = z.infer<typeof SettingsSchema>;

/** Where the photo files are kept. */
export type R2Settings = NonNullable<Env['r2']>;

/** Not in `loadEnv`, which the access script also uses: it never needs the photos. */
export function requirePhotoStorage(env: Env): void {
  if (env.NODE_ENV === 'production' && !env.r2) {
    throw new Error(`Set ${R2_VARIABLES.join(', ')}: production needs the photo storage`);
  }
}

/** Validates the environment, throwing one error that lists every invalid variable. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = SettingsSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
