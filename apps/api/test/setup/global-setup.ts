import { join } from 'node:path';

import { runner } from 'node-pg-migrate';

import { loadTestEnv } from './test-env';

export async function setup(): Promise<void> {
  loadTestEnv();
  await runner({
    databaseUrl: process.env.DATABASE_URL ?? '',
    dir: join(import.meta.dirname, '..', '..', 'migrations'),
    migrationsTable: 'pgmigrations',
    direction: 'up',
    checkOrder: true,
    // The CLI defaults to one transaction for the whole run; the programmatic API does not.
    singleTransaction: true,
    log: () => undefined,
  });
}
