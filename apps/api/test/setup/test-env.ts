import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEnv } from 'node:util';

/**
 * Loads apps/api/.env.test into process.env, overriding existing values so a
 * DATABASE_URL exported in the shell can never point tests at the dev database.
 */
export function loadTestEnv(): void {
  const file = readFileSync(join(__dirname, '..', '..', '.env.test'), 'utf8');
  Object.assign(process.env, parseEnv(file));

  if (!process.env.DATABASE_URL?.includes('/app_test')) {
    throw new Error('Refusing to run integration tests: DATABASE_URL must target app_test');
  }
}
