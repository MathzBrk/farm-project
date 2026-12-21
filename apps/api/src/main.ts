import { createServer, type Server } from 'node:http';

import { createApp } from './app';
import { Database } from './platform/database';
import { loadEnv } from './platform/env';
import { createLogger } from './platform/logger';

const SHUTDOWN_TIMEOUT_MS = 10_000;

/** Stops accepting connections and resolves once in-flight requests finish (idle ones close at once). */
function closeServer(server: Server): Promise<void> {
  if (!server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) reject(error);
      else resolve();
    });
  });
}

function main(): void {
  const env = loadEnv();
  const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
  const database = new Database(env.DATABASE_URL, logger);
  const httpServer = createServer(createApp({ env, logger, database }));

  let shuttingDown = false;
  const shutdown = async (reason: string, exitCode: number): Promise<void> => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ reason }, 'shutting down');

    // Force exit if draining hangs (e.g. a stuck connection)
    setTimeout(() => {
      logger.fatal('shutdown timed out, forcing exit');
      logger.flush();
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    let code = exitCode;
    try {
      await closeServer(httpServer);
      await database.close();
    } catch (error) {
      logger.error({ err: error }, 'error during shutdown');
      code = 1;
    }
    logger.flush();
    process.exit(code);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM', 0));
  process.on('SIGINT', () => void shutdown('SIGINT', 0));
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'uncaught exception');
    void shutdown('uncaughtException', 1);
  });
  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'unhandled rejection');
    void shutdown('unhandledRejection', 1);
  });

  httpServer.once('error', (error) => {
    logger.fatal({ err: error }, `could not listen on ${env.HOST}:${String(env.PORT)}`);
    void shutdown('listen error', 1);
  });
  httpServer.listen(env.PORT, env.HOST, () => {
    logger.info({ host: env.HOST, port: env.PORT }, 'api listening');
  });
}

try {
  main();
} catch (error) {
  // The logger may not exist yet (e.g. invalid environment), so write straight to stderr.
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
