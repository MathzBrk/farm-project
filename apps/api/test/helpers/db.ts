import type { Database } from '../../src/platform/database';

/** Empties every application table in app_test, keeping node-pg-migrate's history. */
export async function truncateAll(database: Database): Promise<void> {
  const { rows } = await database.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'pgmigrations'",
  );
  if (rows.length === 0) return;
  const tables = rows.map((row) => `"public"."${row.tablename}"`).join(', ');
  await database.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}
