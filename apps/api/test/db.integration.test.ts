import { randomUUID } from 'node:crypto';

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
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
    const database = new Database(url, logger);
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

  describe('transaction', () => {
    const INSERT_FARM = 'INSERT INTO farms (id, name) VALUES ($1, $2)';
    const { database } = open('info');

    const farmNames = async () => {
      const { rows } = await database.query<{ name: string }>('SELECT name FROM farms');
      return rows.map(({ name }) => name).sort();
    };

    beforeEach(() => truncateAll(database));

    it('commits every write and returns the result of the work', async () => {
      const result = await database.transaction(async (tx) => {
        await tx.query(INSERT_FARM, [randomUUID(), 'Boa Vista']);
        await tx.query(INSERT_FARM, [randomUUID(), 'Santa Rita']);
        return 'saved';
      });

      expect(result).toBe('saved');
      expect(await farmNames()).toEqual(['Boa Vista', 'Santa Rita']);
    });

    it('undoes every write and passes the error on when the work throws', async () => {
      const failure = new Error('no signal');

      const result = database.transaction(async (tx) => {
        await tx.query(INSERT_FARM, [randomUUID(), 'Boa Vista']);
        throw failure;
      });

      await expect(result).rejects.toBe(failure);
      expect(await farmNames()).toEqual([]);
    });

    it('undoes the earlier writes when the database refuses a later one', async () => {
      const id = randomUUID();

      const result = database.transaction(async (tx) => {
        await tx.query(INSERT_FARM, [id, 'Boa Vista']);
        await tx.query(INSERT_FARM, [id, 'Santa Rita']);
      });

      await expect(result).rejects.toMatchObject({ constraint: 'farms_pkey' });
      expect(await farmNames()).toEqual([]);
    });

    it('fails instead of reporting success when the work hides a refused statement', async () => {
      const id = randomUUID();

      const result = database.transaction(async (tx) => {
        await tx.query(INSERT_FARM, [id, 'Boa Vista']);
        await tx.query(INSERT_FARM, [id, 'Santa Rita']).catch(() => undefined);
      });

      await expect(result).rejects.toThrow('Transaction rolled back');
      expect(await farmNames()).toEqual([]);
    });

    it('hides its writes from other connections until the commit', async () => {
      const seenOutside = await database.transaction(async (tx) => {
        await tx.query(INSERT_FARM, [randomUUID(), 'Boa Vista']);
        return farmNames();
      });

      expect(seenOutside).toEqual([]);
      expect(await farmNames()).toEqual(['Boa Vista']);
    });

    it.each(['read committed', 'repeatable read', 'serializable'] as const)(
      'runs with the isolation level %s',
      async (isolation) => {
        const result = await database.transaction((tx) => tx.query('SHOW transaction_isolation'), {
          isolation,
        });

        expect(result.rows).toEqual([{ transaction_isolation: isolation }]);
      },
    );

    it('uses read committed when no isolation level is given', async () => {
      const result = await database.transaction((tx) => tx.query('SHOW transaction_isolation'));

      expect(result.rows).toEqual([{ transaction_isolation: 'read committed' }]);
    });

    it('returns the connection to the pool after a failure', async () => {
      const poolSize = 10;
      for (let attempt = 0; attempt < poolSize; attempt++) {
        await database.transaction(() => Promise.reject(new Error('fail'))).catch(() => undefined);
      }

      const result = await database.transaction((tx) => tx.query('SELECT 1 AS one'));

      expect(result.rows).toEqual([{ one: 1 }]);
    });

    it('survives losing the connection between two queries', async () => {
      const { database: other, lines } = open('info');

      const result = other.transaction(async (tx) => {
        const { rows } = await tx.query<{ pid: number }>('SELECT pg_backend_pid() AS pid');
        await database.query('SELECT pg_terminate_backend($1)', [rows[0]?.pid]);
        await vi.waitFor(() => {
          expect(lines.some((line) => line.msg === 'transaction client error')).toBe(true);
        });
        await tx.query('SELECT 1');
      });

      await expect(result).rejects.toThrow();
      expect((await other.query('SELECT 1 AS one')).rows).toEqual([{ one: 1 }]);
    });
  });
});
