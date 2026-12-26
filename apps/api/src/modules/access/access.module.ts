import type { PullResponse } from '@family-herd/contracts/sync';
import type { RequestHandler, Router } from 'express';

import type { Database } from '../../platform/database';
import { AddPerson } from './application/use-cases/add-person';
import { CreateFarm } from './application/use-cases/create-farm';
import { EndAccess } from './application/use-cases/end-access';
import { Invite } from './application/use-cases/invite';
import { type AppAddress, runCommand } from './cli/run-command';

/** What the access module offers to `routes.ts` and to the sync. */
export type AccessModule = {
  /** Sign-in, the only route that needs no session. */
  router: Router;
  /** Answers 401, or stores who is asking (see `platform/session.ts`). */
  requireSession: RequestHandler;
  /** The farm and everyone who may be the author of a record, even if their access ended. */
  readFarm: (farmId: string) => Promise<Pick<PullResponse, 'farm' | 'members'>>;
};

/** The commands of `access-cli.ts`, which only the developer runs. No route reaches them. */
export function createAccessScript({ database, app }: { database: Database; app: AppAddress }) {
  const useCases = {
    createFarm: new CreateFarm(database),
    addPerson: new AddPerson(database),
    invite: new Invite(database, app.url),
    endAccess: new EndAccess(database),
  };
  return (args: string[]): Promise<string> => runCommand(args, useCases, app);
}
