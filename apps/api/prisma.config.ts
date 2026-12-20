import { join } from 'node:path';

import { defineConfig, env } from 'prisma/config';

// Prisma 7 does not load .env by itself. Existing variables win (loadEnvFile never overrides).
try {
  process.loadEnvFile(join(import.meta.dirname, '.env'));
} catch {
  // No .env file: rely on the process environment (CI, tests, containers).
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
