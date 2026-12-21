import { createApp } from '../../src/app';
import { Database } from '../../src/platform/database';
import { type Env, loadEnv } from '../../src/platform/env';
import { createMemoryLogger } from './memory-logger';

/**
 * Builds the real app (Express + Postgres) against app_test without opening a port.
 * Drive `app` with supertest.
 */
export function createTestServer(overrides: Partial<Record<keyof Env, string>> = {}) {
  const env = loadEnv({ ...process.env, LOG_LEVEL: 'info', ...overrides });
  const { logger, lines } = createMemoryLogger(env.LOG_LEVEL);
  const database = new Database(env.DATABASE_URL, logger);
  const app = createApp({ env, logger, database });

  return {
    app,
    database,
    lines,
    stop: () => database.close(),
  };
}
