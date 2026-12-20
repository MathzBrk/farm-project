import { env } from './env';
import type { LogLevel } from './env.schema';

export type LogContext = Record<string, unknown>;
export type LogSink = (level: LogLevel, message: string, context?: LogContext) => void;

const SEVERITY: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/** Default sink: the browser console (the only place allowed to call console.*). */
const consoleSink: LogSink = (level, message, context) => {
  if (context === undefined) console[level](message);
  else console[level](message, context);
};

export function createLogger(minLevel: LogLevel) {
  let sink = consoleSink;
  const emit = (level: LogLevel) => (message: string, context?: LogContext) => {
    if (SEVERITY[level] >= SEVERITY[minLevel]) sink(level, message, context);
  };

  return {
    debug: emit('debug'),
    info: emit('info'),
    warn: emit('warn'),
    error: emit('error'),
    /** Single integration point for Sentry or a remote log endpoint. */
    setSink(next: LogSink) {
      sink = next;
    },
  };
}

export type Logger = ReturnType<typeof createLogger>;

export const logger = createLogger(env.VITE_LOG_LEVEL);
