import { afterAll, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { createMemoryLogger } from './helpers/memory-logger';

/**
 * Checks the catalogue instead of one table at a time, so a future table that forgets
 * farm_id in a foreign key or an index fails here without a test of its own.
 */
describe('schema: farm scope of every table (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );

  afterAll(() => database.close());

  it('includes farm_id in every foreign key between two farm-scoped tables', async () => {
    const { rows } = await database.query<{ conname: string }>(
      `SELECT c.conname
         FROM pg_constraint c
         JOIN pg_attribute own ON own.attrelid = c.conrelid AND own.attname = 'farm_id'
         JOIN pg_attribute target ON target.attrelid = c.confrelid AND target.attname = 'farm_id'
        WHERE c.contype = 'f'
          AND c.connamespace = 'public'::regnamespace
          AND NOT own.attnum = ANY (c.conkey)
        ORDER BY c.conname`,
    );

    expect(rows.map((row) => row.conname)).toEqual([]);
  });

  it('checks the foreign keys of every farm-scoped table', async () => {
    const { rows } = await database.query<{ count: string }>(
      `SELECT count(*)
         FROM pg_constraint c
         JOIN pg_attribute own ON own.attrelid = c.conrelid AND own.attname = 'farm_id'
         JOIN pg_attribute target ON target.attrelid = c.confrelid AND target.attname = 'farm_id'
        WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace`,
    );

    // Guards the test above against a query that silently matches nothing.
    expect(Number(rows[0]?.count)).toBeGreaterThan(20);
  });

  it('gives every farm-scoped table a non-partial index that starts with farm_id', async () => {
    const { rows } = await database.query<{ relname: string }>(
      `SELECT t.relname
         FROM pg_class t
         JOIN pg_attribute a ON a.attrelid = t.oid AND a.attname = 'farm_id'
        WHERE t.relkind = 'r'
          AND t.relnamespace = 'public'::regnamespace
          AND NOT EXISTS (
            SELECT 1 FROM pg_index i
             WHERE i.indrelid = t.oid AND i.indpred IS NULL AND i.indkey[0] = a.attnum
          )
        ORDER BY t.relname`,
    );

    expect(rows.map((row) => row.relname)).toEqual([]);
  });
});
