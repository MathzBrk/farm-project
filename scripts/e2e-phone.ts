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

function run(cwd: string, args: readonly string[], changes: NodeJS.ProcessEnv): void {
  const env = { ...process.env, ...changes };
  const { status } = spawnSync('pnpm', args, { cwd, env, stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}

// The app that the family gets: with NODE_ENV=test, Vite would build the one of development.
// Without an address, it calls the API of this test, whatever the .env of the developer has.
run(ROOT, ['exec', 'turbo', 'run', 'build'], { NODE_ENV: 'production', VITE_API_URL: '' });
run(API_DIR, ['run', 'db:migrate'], testEnv);
run(
  WEB_DIR,
  [
    ...['exec', 'playwright', 'test', '--config', 'playwright.phone.config.ts'],
    ...process.argv.slice(2),
  ],
  testEnv,
);
