import { randomUUID } from 'node:crypto';

import cors from 'cors';
import express, { json } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';

import { createHealthRouter } from './http/health';
import type { Database } from './platform/database';
import type { Env } from './platform/env';
import { createErrorHandler, notFoundHandler } from './platform/errors';
import type { Logger } from './platform/logger';
import { createApiRouter } from './routes';

export type AppDeps = {
  env: Env;
  logger: Logger;
  database: Database;
};

/** Builds the Express app without listening, so tests can drive it directly. */
export function createApp({ env, logger, database }: AppDeps) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id = typeof incoming === 'string' && incoming.length > 0 ? incoming : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      customLogLevel: (_req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      autoLogging: { ignore: (req) => req.url === '/healthz' },
    }),
  );
  app.use(createHealthRouter({ database, logger }));
  app.use(
    '/api',
    cors({ origin: env.CORS_ORIGINS }),
    json({ limit: env.BODY_LIMIT }),
    createApiRouter(),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler({ exposeDetails: env.NODE_ENV !== 'production' }));

  return app;
}
