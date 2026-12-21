import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Parses apps/api/.env.test and applies TEST_DATABASE_URL when it is set (for a
 * database on another host or port). Whatever the source, the URL must target app_test.
 */
export function resolveTestEnv(file: string, override: string | undefined): NodeJS.ProcessEnv {
  const values: NodeJS.ProcessEnv = { ...parseEnv(file) };
  if (override) values.DATABASE_URL = override;

  if (!values.DATABASE_URL?.includes('/app_test')) {
    throw new Error('Refusing to run integration tests: DATABASE_URL must target app_test');
  }
  return values;
}

/**
 * Loads apps/api/.env.test into process.env, overriding existing values so a
 * DATABASE_URL exported in the shell can never point tests at the dev database.
 */
export function loadTestEnv(): void {
  const file = readFileSync(join(import.meta.dirname, '..', '..', '.env.test'), 'utf8');
  Object.assign(process.env, resolveTestEnv(file, process.env.TEST_DATABASE_URL));
}
