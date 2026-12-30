import type { PullResponse } from '@family-herd/contracts/sync';
import type { RequestHandler, Router } from 'express';

import type { DatabaseAccess } from '../../platform/database';
import { AddPerson } from './application/use-cases/add-person';
import { CheckSession } from './application/use-cases/check-session';
import { CreateFarm } from './application/use-cases/create-farm';
import { EndAccess } from './application/use-cases/end-access';
import { Invite } from './application/use-cases/invite';
import { ReadFarm } from './application/use-cases/read-farm';
import { SetUpFarm } from './application/use-cases/set-up-farm';
import { SignIn } from './application/use-cases/sign-in';
import { type AppAddress, runCommand } from './cli/run-command';
import { createAccessRouter } from './http/access-router';
import type { AttemptCounter } from './http/limit-attempts-by-counter';
import { createRequireSession } from './http/require-session';

export type { AttemptCounter };

type Deps = { database: DatabaseAccess; signInAttempts?: AttemptCounter | undefined };

/** What the access module offers to `routes.ts` and to the sync. */
export type AccessModule = {
  /** Sign-in, the only route that needs no session. */
  router: Router;
  /** Answers 401, or stores who is asking (see `platform/session.ts`). */
  requireSession: RequestHandler;
  /** The farm and everyone who may be the author of a record, even if their access ended. */
  readFarm: (farmId: string) => Promise<Pick<PullResponse, 'farm' | 'members'>>;
};

export function createAccessModule({ database, signInAttempts }: Deps): AccessModule {
  const readFarm = new ReadFarm(database);
  return {
    router: createAccessRouter({ signIn: new SignIn(database), signInAttempts }),
    requireSession: createRequireSession({ checkSession: new CheckSession(database) }),
    readFarm: (farmId) => readFarm.execute({ farmId }),
  };
}

/** The commands of `access-cli.ts`, which only the developer runs. No route reaches them. */
export function createAccessScript({
  database,
  app,
}: {
  database: DatabaseAccess;
  app: AppAddress;
}) {
  const useCases = {
    setUpFarm: new SetUpFarm(database, app.url),
    createFarm: new CreateFarm(database),
    addPerson: new AddPerson(database),
    invite: new Invite(database, app.url),
    endAccess: new EndAccess(database),
  };
  return (args: string[]): Promise<string> => runCommand(args, useCases, app);
}
