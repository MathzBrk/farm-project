import type { PullResponse } from '@family-herd/contracts/sync';
import type { RequestHandler, Router } from 'express';

/** What the access module offers to `routes.ts` and to the sync. */
export type AccessModule = {
  /** Sign-in, the only route that needs no session. */
  router: Router;
  /** Answers 401, or stores who is asking (see `platform/session.ts`). */
  requireSession: RequestHandler;
  /** The farm and everyone who may be the author of a record, even if their access ended. */
  readFarm: (farmId: string) => Promise<Pick<PullResponse, 'farm' | 'members'>>;
};
