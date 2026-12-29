import { Router } from 'express';

import type { DatabaseAccess } from '../platform/database';
import type { Logger } from '../platform/logger';

const READINESS_TIMEOUT_MS = 2_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timed out after ${String(ms)}ms`));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

export function createHealthRouter({
  database,
  logger,
}: {
  database: DatabaseAccess;
  logger: Logger;
}) {
  const router = Router();

  // Liveness: the process is up and serving HTTP.
  router.get('/healthz', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Readiness: the database answers within the timeout.
  router.get('/readyz', async (_req, res) => {
    try {
      await withTimeout(database.query('SELECT 1'), READINESS_TIMEOUT_MS);
      res.json({ status: 'ready' });
    } catch (error) {
      logger.warn({ err: error }, 'readiness check failed: database unavailable');
      res.status(503).json({ status: 'unavailable' });
    }
  });

  return router;
}
