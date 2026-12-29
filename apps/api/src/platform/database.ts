import pg, { type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

import type { Logger } from './logger';

const BEGIN = {
  'read committed': 'BEGIN ISOLATION LEVEL READ COMMITTED',
  'repeatable read': 'BEGIN ISOLATION LEVEL REPEATABLE READ',
  serializable: 'BEGIN ISOLATION LEVEL SERIALIZABLE',
} as const;

type TransactionOptions = {
  /** Above read committed, PostgreSQL may fail with 40001: the caller repeats the transaction. */
  isolation?: keyof typeof BEGIN;
};

/** What the app needs of the database. The Worker gives one that changes at each request. */
export type DatabaseAccess = Pick<Database, 'query' | 'transaction'>;

/** A Postgres connection pool and its query entry point: one per process, or per Worker request. */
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
    return this.run<R>(this.pool, text, params);
  }

  /**
   * Commits everything `work` wrote through `tx`, or nothing if it throws. Returning a value
   * always commits, so a use case decides on a business failure before its first write.
   */
  async transaction<T>(
    work: (tx: Pick<Database, 'query'>) => Promise<T>,
    { isolation = 'read committed' }: TransactionOptions = {},
  ): Promise<T> {
    const client = await this.pool.connect();
    // The pool listens only to idle clients; without this, a connection lost between two
    // queries would crash the process.
    const onError = (error: Error) => {
      this.logger.error({ err: error }, 'transaction client error');
    };
    client.on('error', onError);
    let reusable = true;
    try {
      await client.query(BEGIN[isolation]);
      const result = await work({ query: (text, params) => this.run(client, text, params) });
      const { command } = await client.query('COMMIT');
      // PostgreSQL answers COMMIT with ROLLBACK, not an error, when a statement had failed.
      if (command !== 'COMMIT') throw new Error('Transaction rolled back: a statement had failed');
      return result;
    } catch (error) {
      reusable = await this.rollback(client);
      throw error;
    } finally {
      client.off('error', onError);
      client.release(!reusable);
    }
  }

  close(): Promise<void> {
    return this.pool.end();
  }

  /** Returns whether the connection can go back to the pool; the first error is the one to report. */
  private async rollback(client: PoolClient): Promise<boolean> {
    try {
      await client.query('ROLLBACK');
      return true;
    } catch (error) {
      this.logger.error({ err: error }, 'rollback failed');
      return false;
    }
  }

  private async run<R extends QueryResultRow>(
    connection: pg.Pool | PoolClient,
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<R>> {
    const started = performance.now();
    const result = await connection.query<R>(text, params);
    this.logger.debug(
      { query: text, durationMs: Math.round(performance.now() - started) },
      'database query',
    );
    return result;
  }
}
