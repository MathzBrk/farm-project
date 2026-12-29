import { randomUUID } from 'node:crypto';

import cors from 'cors';
import express, { json } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';

import { createHealthRouter } from './http/health';
import type { AttemptCounter } from './modules/access/access.module';
import type { DatabaseAccess } from './platform/database';
import type { Env } from './platform/env';
import { createErrorHandler, notFoundHandler } from './platform/errors';
import type { Logger } from './platform/logger';
import { createApiRouter } from './routes';

export type AppDeps = {
  env: Env;
  logger: Logger;
  database: DatabaseAccess;
  /** Without it, wrong sign-in attempts are counted in memory, which needs a single process. */
  signInAttempts?: AttemptCounter | undefined;
};

/** Fifty notes of 5,000 characters take up to 1.5 MB: JSON may need 6 bytes for one character. */
const PUSH_BODY_LIMIT = '2mb';

/** Builds the Express app without listening, so tests can drive it directly. */
export function createApp({ env, logger, database, signInAttempts }: AppDeps) {
  const app = express();

  app.disable('x-powered-by');
  // On a server, one proxy (such as Caddy) stands in front. Without this, every phone would have the
  // proxy's address and share one limit of wrong sign-in attempts.
  app.set('trust proxy', 1);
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
  app.use('/api', cors({ origin: env.CORS_ORIGINS }));
  // Before the general parser, which skips a body that was already read.
  app.use('/api/sync/push', json({ limit: PUSH_BODY_LIMIT }));
  app.use(
    '/api',
    json({ limit: env.BODY_LIMIT }),
    createApiRouter({ database, logger, r2: env.r2, signInAttempts }),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler({ exposeDetails: env.NODE_ENV !== 'production' }));

  return app;
}
