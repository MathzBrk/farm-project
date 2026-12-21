import { afterAll, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { createMemoryLogger } from './helpers/memory-logger';

function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return url;
}

describe('Database (integration)', () => {
  const opened: Database[] = [];

  function open(level: 'debug' | 'info', url = databaseUrl()) {
    const { logger, lines } = createMemoryLogger(level);
    const database = new Database({ DATABASE_URL: url }, logger);
    opened.push(database);
    return { database, lines };
  }

  afterAll(async () => {
    await Promise.allSettled(opened.map((database) => database.close()));
  });

  it('runs a parameterized query and returns its rows', async () => {
    const { database } = open('info');

    const result = await database.query<{ answer: number }>('SELECT $1::int AS answer', [42]);

    expect(result.rows).toEqual([{ answer: 42 }]);
  });

  it('logs the query text and duration at debug level, never the parameters', async () => {
    const { database, lines } = open('debug');

    await database.query('SELECT $1::text AS value', ['top-secret']);

    const entry = lines.find((line) => line.msg === 'database query');
    expect(entry?.level).toBe(20);
    expect(entry?.query).toBe('SELECT $1::text AS value');
    expect(typeof entry?.durationMs).toBe('number');
    expect(JSON.stringify(lines)).not.toContain('top-secret');
  });

  it('does not log queries when the level is info', async () => {
    const { database, lines } = open('info');

    await database.query('SELECT 1');

    expect(lines.filter((line) => line.msg === 'database query')).toHaveLength(0);
  });

  it('rejects queries after close()', async () => {
    const { database } = open('info');
    await database.query('SELECT 1');

    await database.close();

    await expect(database.query('SELECT 1')).rejects.toThrow();
  });

  it('fails fast when the database is unreachable', async () => {
    const { database } = open('info', 'postgresql://postgres:postgres@127.0.0.1:1/app_test');
    const started = Date.now();

    await expect(database.query('SELECT 1')).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(3_000);
  });
});
