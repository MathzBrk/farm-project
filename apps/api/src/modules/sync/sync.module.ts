import type { Router } from 'express';

import type { Logger } from '../../platform/logger';
import type { AccessModule } from '../access/access.module';
import type { HerdModule } from '../herd/herd.module';
import { PullFarm } from './application/use-cases/pull-farm';
import { PushOperations } from './application/use-cases/push-operations';
import { createSyncRouter } from './http/sync.router';

type SyncDeps = Pick<HerdModule, 'operations' | 'readHerd'> &
  Pick<AccessModule, 'readFarm'> & { logger: Logger };

/** Runs no SQL: it reaches the records only through what the other modules offer. */
export function createSyncModule({ operations, readHerd, readFarm, logger }: SyncDeps): {
  router: Router;
} {
  return {
    router: createSyncRouter({
      pushOperations: new PushOperations(operations, logger),
      pullFarm: new PullFarm({ readHerd, readFarm }),
    }),
  };
}
