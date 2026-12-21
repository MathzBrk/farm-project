import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from './generated/prisma/client';
import type { Env } from './platform/env';
import type { Logger } from './platform/logger';

export function createPrisma(env: Pick<Env, 'DATABASE_URL'>, logger: Logger): PrismaClient {
  const prisma = new PrismaClient({
    // Short connect timeout so /readyz fails fast when Postgres is down
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 2_000 }),
    log: [
      { emit: 'event', level: 'query' },
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  });

  // Parameters are intentionally not logged (they may contain user data).
  prisma.$on('query', (event) => {
    logger.debug({ query: event.query, durationMs: event.duration }, 'prisma query');
  });
  prisma.$on('warn', (event) => {
    logger.warn({ target: event.target }, event.message);
  });
  prisma.$on('error', (event) => {
    logger.error({ target: event.target }, event.message);
  });

  return prisma;
}
