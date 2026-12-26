import type { PullResponse } from '@family-herd/contracts/sync';
import type { RequestHandler, Router } from 'express';

import type { Database } from '../../platform/database';
import { AddPerson } from './application/use-cases/add-person';
import { CreateFarm } from './application/use-cases/create-farm';

/** What the access module offers to `routes.ts` and to the sync. */
export type AccessModule = {
  /** Sign-in, the only route that needs no session. */
  router: Router;
  /** Answers 401, or stores who is asking (see `platform/session.ts`). */
  requireSession: RequestHandler;
  /** The farm and everyone who may be the author of a record, even if their access ended. */
  readFarm: (farmId: string) => Promise<Pick<PullResponse, 'farm' | 'members'>>;
};

/** What only the developer does, through `access-cli.ts`. No route reaches these. */
export function createAccessCommands({ database }: { database: Database }) {
  return {
    createFarm: new CreateFarm(database),
    addPerson: new AddPerson(database),
  };
}
