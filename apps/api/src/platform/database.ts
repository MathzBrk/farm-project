import pg, { type QueryResult, type QueryResultRow } from 'pg';

import type { Env } from './env';
import type { Logger } from './logger';

/** The API's single Postgres connection pool and query entry point. */
export class Database {
  readonly #pool: pg.Pool;
  readonly #logger: Logger;

  constructor(env: Pick<Env, 'DATABASE_URL'>, logger: Logger) {
    this.#logger = logger;
    this.#pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      // pg waits forever by default; a short timeout lets /readyz fail fast when Postgres is down.
      connectionTimeoutMillis: 2_000,
      idleTimeoutMillis: 10_000,
      max: 10,
    });
    // An idle client losing its connection emits here; without a listener the process would crash.
    this.#pool.on('error', (error) => {
      logger.error({ err: error }, 'idle database client error');
    });
  }

  /** Parameters are never logged: they may contain user data. */
  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<R>> {
    const started = performance.now();
    const result = await this.#pool.query<R>(text, params);
    this.#logger.debug(
      { query: text, durationMs: Math.round(performance.now() - started) },
      'database query',
    );
    return result;
  }

  close(): Promise<void> {
    return this.#pool.end();
  }
}
