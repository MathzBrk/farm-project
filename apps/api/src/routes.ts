import { Router } from 'express';

import { createAccessModule } from './modules/access/access.module';
import { createHerdModule } from './modules/herd/herd.module';
import { createSyncModule } from './modules/sync/sync.module';
import type { Database } from './platform/database';
import type { Logger } from './platform/logger';

type ApiDeps = { database: Database; logger: Logger };

/** Mounts every module under /api. Everything after the session check needs a session. */
export function createApiRouter({ database, logger }: ApiDeps) {
  const access = createAccessModule({ database });
  const herd = createHerdModule({ database });
  const sync = createSyncModule({
    operations: herd.operations,
    readHerd: herd.readHerd,
    readFarm: access.readFarm,
    logger,
  });

  const router = Router();
  router.use(access.router);
  router.use(access.requireSession);
  router.use(herd.router);
  router.use(sync.router);
  return router;
}
