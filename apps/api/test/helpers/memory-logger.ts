import { Writable } from 'node:stream';

import type { Env } from '../../src/platform/env';
import { createLogger, type Logger } from '../../src/platform/logger';

/** A real pino logger that collects parsed JSON lines in memory. */
export function createMemoryLogger(level: Env['LOG_LEVEL'] = 'debug'): {
  logger: Logger;
  lines: Record<string, unknown>[];
} {
  const lines: Record<string, unknown>[] = [];
  const destination = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      callback();
    },
  });
  return { logger: createLogger({ level, pretty: false, destination }), lines };
}
