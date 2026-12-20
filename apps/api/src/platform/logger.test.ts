import { Writable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { createLogger } from './logger';

function memoryDestination() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()) as Record<string, unknown>);
      callback();
    },
  });
  return { stream, lines };
}

describe('createLogger', () => {
  it('writes JSON with the service name, ISO time and message', () => {
    const { stream, lines } = memoryDestination();
    createLogger({ level: 'info', pretty: false, destination: stream }).info('hello');

    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ service: 'api', msg: 'hello', level: 30 });
    expect(String(lines[0]?.time)).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('redacts credentials in headers and nested secret fields', () => {
    const { stream, lines } = memoryDestination();
    const logger = createLogger({ level: 'info', pretty: false, destination: stream });

    logger.info({
      req: { headers: { authorization: 'Bearer abc', cookie: 'sid=1', accept: 'json' } },
      user: { password: 'p', token: 't', secret: 's', name: 'ana' },
    });

    expect(lines[0]).toMatchObject({
      req: { headers: { authorization: '[Redacted]', cookie: '[Redacted]', accept: 'json' } },
      user: { password: '[Redacted]', token: '[Redacted]', secret: '[Redacted]', name: 'ana' },
    });
  });

  it('respects the level and emits nothing when silent', () => {
    const info = memoryDestination();
    const infoLogger = createLogger({ level: 'info', pretty: false, destination: info.stream });
    infoLogger.debug('hidden');
    infoLogger.warn('shown');

    const silent = memoryDestination();
    createLogger({ level: 'silent', pretty: false, destination: silent.stream }).error('nope');

    expect(info.lines.map((line) => line.msg)).toEqual(['shown']);
    expect(silent.lines).toHaveLength(0);
  });
});
