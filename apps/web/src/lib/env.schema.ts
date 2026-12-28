import { z } from 'zod';

const LogLevel = z.enum(['debug', 'info', 'warn', 'error']);

/**
 * A path or a slash at the end would break every address of the API. It does not use
 * `URL.canParse`, which iOS 16 and Chrome 111 do not have.
 */
const isOriginOrEmpty = (value: string) => value === '' || /^https?:\/\/[^/?#\s]+$/.test(value);

const WebEnvSchema = z
  .object({
    MODE: z.string(),
    VITE_LOG_LEVEL: LogLevel.optional(),
    VITE_API_URL: z
      .string()
      .refine(isOriginOrEmpty, 'Only the origin, as in https://api.farm')
      .default(''),
  })
  .transform(({ MODE, VITE_LOG_LEVEL, VITE_API_URL }) => ({
    VITE_API_URL,
    VITE_LOG_LEVEL: VITE_LOG_LEVEL ?? (MODE === 'production' ? 'warn' : 'info'),
  }));

export type LogLevel = z.infer<typeof LogLevel>;
export type WebEnv = z.output<typeof WebEnvSchema>;

export function parseWebEnv(source: Record<string, unknown>): WebEnv {
  const result = WebEnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid web environment:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
