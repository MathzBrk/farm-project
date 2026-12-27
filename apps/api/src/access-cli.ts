// The developer's script to let the family in: `pnpm --filter @family-herd/api run access <command>`,
// with `run`, because pnpm has a command of its own called `access`.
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
    const run = createAccessScript({
      database,
      app: { url: env.APP_URL, production: env.NODE_ENV === 'production' },
    });
    process.stdout.write(`${await run(process.argv.slice(2))}\n`);
  } finally {
    await database.close();
  }
}

try {
  await main();
} catch (error) {
  // A host with several addresses (IPv4 and IPv6) fails with one error for each, in an
  // AggregateError that has no message of its own.
  const causes: unknown[] = error instanceof AggregateError ? error.errors : [error];
  for (const cause of causes) {
    process.stderr.write(`${cause instanceof Error ? cause.message : String(cause)}\n`);
  }
  process.exitCode = 1;
}
