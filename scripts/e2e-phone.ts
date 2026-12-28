// Playwright tests of the app of the family, against the built API and Postgres (app_test).
// Usage: `pnpm e2e:phone` (requires `pnpm db:up`). Never touches the dev database.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { resolveTestEnv } from '../apps/api/test/setup/test-env.ts';

const ROOT = join(import.meta.dirname, '..');
const API_DIR = join(ROOT, 'apps', 'api');
const WEB_DIR = join(ROOT, 'apps', 'web');

const testEnv = resolveTestEnv(
  readFileSync(join(API_DIR, '.env.test'), 'utf8'),
  process.env.TEST_DATABASE_URL,
);

function run(cwd: string, args: readonly string[]): void {
  // Empty: the app calls the API of this test, even if the .env of the developer has another one.
  const env = { ...process.env, ...testEnv, VITE_API_URL: '' };
  const { status } = spawnSync('pnpm', args, { cwd, env, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}

run(ROOT, ['exec', 'turbo', 'run', 'build']);
run(API_DIR, ['run', 'db:migrate']);
run(WEB_DIR, [
  ...['exec', 'playwright', 'test', '--config', 'playwright.phone.config.ts'],
  ...process.argv.slice(2),
]);
