import { describe, expect, it } from 'vitest';

import { RequestDatabase } from '../src/platform/request-database';
import { createMemoryLogger } from './helpers/memory-logger';

const URL = process.env.DATABASE_URL ?? '';
const CONNECTION = 'SELECT pg_backend_pid() AS pid';

describe('RequestDatabase (integration)', () => {
  const { logger } = createMemoryLogger('silent');

  it('uses one connection for a request and another for the next', async () => {
    const database = new RequestDatabase(logger);
    const request = async () => {
      const first = await database.query<{ pid: number }>(CONNECTION);
      const second = await database.transaction((tx) => tx.query<{ pid: number }>(CONNECTION));
      return [first.rows[0]?.pid, second.rows[0]?.pid];
    };

    const [one, other] = await Promise.all([
      database.run(URL, request),
      database.run(URL, request),
    ]);

    expect(one[0]).toBe(one[1]);
    expect(other[0]).toBe(other[1]);
    expect(one[0]).not.toBe(other[0]);
  });

  it('refuses to work outside a request', () => {
    const database = new RequestDatabase(logger);

    expect(() => database.query('SELECT 1')).toThrow('outside a request');
  });
});
