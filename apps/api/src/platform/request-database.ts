import { AsyncLocalStorage } from 'node:async_hooks';

import { Database, type DatabaseAccess } from './database';
import type { Logger } from './logger';

/**
 * For Cloudflare Workers, where a connection belongs to the request that opened it: another request
 * that used it would hang. Each request gets its own `Database`, and the app, which is built only
 * once, uses this object. On a server, use `Database`: one pool for the whole process.
 */
export class RequestDatabase implements DatabaseAccess {
  private readonly current = new AsyncLocalStorage<Database>();
  private readonly logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Everything that `work` starts uses a new `Database`. Nothing closes it: when
   * the request ends, the Workers runtime ends its connections.
   */
  run<T>(connectionString: string, work: () => T): T {
    return this.current.run(new Database(connectionString, this.logger), work);
  }

  query: DatabaseAccess['query'] = (text, params) => this.database().query(text, params);

  transaction: DatabaseAccess['transaction'] = (work, options) =>
    this.database().transaction(work, options);

  private database(): Database {
    const database = this.current.getStore();
    if (!database) throw new Error('The database was used outside a request');
    return database;
  }
}
