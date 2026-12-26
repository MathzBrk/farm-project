import type { Router } from 'express';

import type { Logger } from '../../platform/logger';
import type { HerdModule } from '../herd/herd.module';
import { PushOperations } from './application/use-cases/push-operations';
import { createSyncRouter } from './http/sync.router';

type SyncDeps = Pick<HerdModule, 'operations'> & { logger: Logger };

/** Runs no SQL: it reaches the records only through what the other modules offer. */
export function createSyncModule({ operations, logger }: SyncDeps): { router: Router } {
  return { router: createSyncRouter({ pushOperations: new PushOperations(operations, logger) }) };
}
