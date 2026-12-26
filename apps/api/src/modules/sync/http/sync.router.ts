import { pushRequestSchema } from '@family-herd/contracts/sync';
import { Router } from 'express';

import { parse } from '../../../platform/errors';
import { sessionOf } from '../../../platform/session';
import type { PushOperations } from '../application/use-cases/push-operations';

type SyncUseCases = { pushOperations: PushOperations };

/** Mount behind the session check. */
export function createSyncRouter({ pushOperations }: SyncUseCases): Router {
  const router = Router();

  router.post('/sync/push', async (req, res) => {
    const { operations } = parse(pushRequestSchema, req.body);
    res.json(await pushOperations.execute(sessionOf(res), operations));
  });

  return router;
}
