import { createApp } from '../../src/app';
import { createPrisma } from '../../src/db';
import { type Env, loadEnv } from '../../src/platform/env';
import { createMemoryLogger } from './memory-logger';

/**
 * Builds the real app (Express + Prisma) against app_test without opening a port.
 * Drive `app` with supertest.
 */
export function createTestServer(overrides: Partial<Record<keyof Env, string>> = {}) {
  const env = loadEnv({ ...process.env, LOG_LEVEL: 'info', ...overrides });
  const { logger, lines } = createMemoryLogger(env.LOG_LEVEL);
  const prisma = createPrisma(env, logger);
  const app = createApp({ env, logger, prisma });

  return {
    app,
    prisma,
    lines,
    stop: () => prisma.$disconnect(),
  };
}
