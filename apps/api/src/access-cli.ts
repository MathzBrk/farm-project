// The developer's script to let the family in: `pnpm --filter @family-herd/api access <command>`.
// It is built with the API, so it also runs on the server: `node dist/access-cli.js <command>`.
import { createAccessScript } from './modules/access/access.module';
import { Database } from './platform/database';
import { loadEnv } from './platform/env';
import { createLogger } from './platform/logger';

async function main(): Promise<void> {
  const env = loadEnv();
  // Logs go to stderr, so stdout has only the answer.
  const logger = createLogger({
    level: env.LOG_LEVEL,
    pretty: false,
    destination: process.stderr,
  });
  const database = new Database(env.DATABASE_URL, logger);
  try {
    const run = createAccessScript({ database, appUrl: env.APP_URL });
    process.stdout.write(`${await run(process.argv.slice(2))}\n`);
  } finally {
    await database.close();
  }
}

try {
  await main();
} catch (error) {
  // A refused connection is an AggregateError with an empty message.
  const reason = error instanceof Error && error.message !== '' ? error.message : String(error);
  process.stderr.write(`${reason}\n`);
  process.exitCode = 1;
}
