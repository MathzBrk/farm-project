import { afterAll, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';

describe('test database setup (integration)', () => {
  const database = new Database(
    { DATABASE_URL: process.env.DATABASE_URL ?? '' },
    createMemoryLogger('silent').logger,
  );

  afterAll(async () => {
    await database.query('DROP TABLE IF EXISTS truncate_probe');
    await database.close();
  });

  it('applies migrations with node-pg-migrate before the suite runs', async () => {
    const { rows } = await database.query<{ name: string | null }>(
      "SELECT to_regclass('public.pgmigrations')::text AS name",
    );

    expect(rows[0]?.name).toBe('pgmigrations');
  });

  it('truncateAll empties application tables and keeps the migration history', async () => {
    await database.query('CREATE TABLE IF NOT EXISTS truncate_probe (id int)');
    await database.query('INSERT INTO truncate_probe VALUES (1)');
    const { rows: before } = await database.query<{ count: string }>(
      'SELECT count(*) FROM pgmigrations',
    );

    await truncateAll(database);

    const { rows: probe } = await database.query<{ count: string }>(
      'SELECT count(*) FROM truncate_probe',
    );
    const { rows: after } = await database.query<{ count: string }>(
      'SELECT count(*) FROM pgmigrations',
    );
    expect(probe[0]?.count).toBe('0');
    expect(after).toEqual(before);
  });
});
