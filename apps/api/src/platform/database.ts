import pg, { type QueryResult, type QueryResultRow } from 'pg';

import type { Logger } from './logger';

/** The API's single Postgres connection pool and query entry point. */
export class Database {
  private readonly pool: pg.Pool;
  private readonly logger: Logger;

  constructor(connectionString: string, logger: Logger) {
    this.logger = logger;
    this.pool = new pg.Pool({
      connectionString,
      // pg waits forever by default; a short timeout lets /readyz fail fast when Postgres is down.
      connectionTimeoutMillis: 2_000,
    });
    // An idle client losing its connection emits here; without a listener the process would crash.
    this.pool.on('error', (error) => {
      logger.error({ err: error }, 'idle database client error');
    });
  }

  /** Parameters are never logged: they may contain user data. */
  async query<R extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<R>> {
    const started = performance.now();
    const result = await this.pool.query<R>(text, params);
    this.logger.debug(
      { query: text, durationMs: Math.round(performance.now() - started) },
      'database query',
    );
    return result;
  }

  close(): Promise<void> {
    return this.pool.end();
  }
}
