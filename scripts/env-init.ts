// Copies apps/*/.env.example to apps/*/.env when the .env file is missing.
import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const appsDir = join(import.meta.dirname, '..', 'apps');
const apps = existsSync(appsDir) ? readdirSync(appsDir) : [];

for (const app of apps) {
  const example = join(appsDir, app, '.env.example');
  const target = join(appsDir, app, '.env');
  if (!existsSync(example)) continue;
  if (existsSync(target)) {
    process.stdout.write(`skip    apps/${app}/.env (already exists)\n`);
    continue;
  }
  copyFileSync(example, target);
  process.stdout.write(`created apps/${app}/.env\n`);
}
