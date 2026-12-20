import { execFileSync } from 'node:child_process';

import { loadTestEnv } from './test-env';

export function setup(): void {
  loadTestEnv();
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    env: process.env,
    stdio: 'pipe',
  });
}
