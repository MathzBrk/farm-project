import { createApp } from './app';
import { Database } from './platform/database';
import { loadEnv, R2_VARIABLES } from './platform/env';
import { createLogger } from './platform/logger';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function main(): void {
  const env = loadEnv();
  // Not in `loadEnv`, which the access script also uses: it never needs the photos.
  if (env.NODE_ENV === 'production' && !env.r2) {
    throw new Error(`Set ${R2_VARIABLES.join(', ')}: production needs the photo storage`);
  }
  const logger = createLogger({ level: env.LOG_LEVEL, pretty: env.NODE_ENV === 'development' });
  const database = new Database(env.DATABASE_URL, logger);
  const app = createApp({ env, logger, database });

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
      // Stops accepting connections and waits for in-flight requests.
      await server[Symbol.asyncDispose]();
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

  const server = app.listen(env.PORT, env.HOST, (error) => {
    if (error) {
      logger.fatal({ err: error }, `could not listen on ${env.HOST}:${String(env.PORT)}`);
      logger.flush();
      process.exit(1);
    }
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
