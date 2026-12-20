import { type DestinationStream, type Logger, type LoggerOptions as PinoOptions, pino } from 'pino';

import type { Env } from './env';

export type { Logger };

export interface LoggerOptions {
  level: Env['LOG_LEVEL'];
  /** Human-readable output via pino-pretty (development only). */
  pretty: boolean;
  /** Custom sink, used by tests. Ignored when `pretty` is true. */
  destination?: DestinationStream;
}

const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.secret',
];

export function createLogger({ level, pretty, destination }: LoggerOptions): Logger {
  const options: PinoOptions = {
    level,
    base: { service: 'api' },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: REDACTED_PATHS, censor: '[Redacted]' },
  };

  if (pretty) return pino({ ...options, transport: { target: 'pino-pretty' } });
  return destination ? pino(options, destination) : pino(options);
}
