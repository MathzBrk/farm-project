import type {
  PullResponse,
  RejectionCode,
  SyncOperation,
  WarningCode,
} from '@family-herd/contracts/sync';
import type { LocalDate } from '@family-herd/domain/herd';
import { Router } from 'express';

import type { Database } from '../../platform/database';
import type { Session } from '../../platform/session';
import { CorrectEventDate } from './application/use-cases/correct-event-date';
import { CorrectInseminationFather } from './application/use-cases/correct-insemination-father';
import { ReadHerd } from './application/use-cases/read-herd';
import { RegisterAnimal } from './application/use-cases/register-animal';
import { RegisterCalving } from './application/use-cases/register-calving';
import { RegisterExit } from './application/use-cases/register-exit';
import { RegisterInsemination } from './application/use-cases/register-insemination';
import { RegisterNote } from './application/use-cases/register-note';
import { RegisterPhoto } from './application/use-cases/register-photo';
import { RegisterPregnancy } from './application/use-cases/register-pregnancy';
import { RegisterPregnancyLoss } from './application/use-cases/register-pregnancy-loss';
import { RegisterWeaning } from './application/use-cases/register-weaning';
import { SetCoverPhoto } from './application/use-cases/set-cover-photo';
import { UndoExit } from './application/use-cases/undo-exit';
import { UpdateAnimal } from './application/use-cases/update-animal';
import { UpdateNote } from './application/use-cases/update-note';
import { VoidRecord } from './application/use-cases/void-record';

/** The author and the farm come from the session; `today` is the UTC date. */
export type OperationContext = Session & { today: LocalDate };

export type OperationOutcome =
  | { status: 'applied'; warnings: { code: WarningCode; animalId: string }[] }
  | { status: 'rejected'; code: RejectionCode };

/** One use case per operation. A missing one does not compile. */
type OperationHandlers = {
  readonly [T in SyncOperation['type']]: (
    operation: Extract<SyncOperation, { type: T }>,
    context: OperationContext,
  ) => Promise<OperationOutcome>;
};

/** What the herd module offers to `routes.ts` and to the sync. */
export type HerdModule = {
  /** Photo files and the diary search: what cannot wait in the phone's queue. */
  router: Router;
  operations: OperationHandlers;
  /** Every record of the farm that was not undone. */
  readHerd: (farmId: string) => Promise<Omit<PullResponse, 'farm' | 'members'>>;
};

type Deps = { database: Database };

type UseCase<T> = {
  execute: (operation: T, context: OperationContext) => Promise<OperationOutcome>;
};

const handler =
  <T>(useCase: UseCase<T>): UseCase<T>['execute'] =>
  (operation, context) =>
    useCase.execute(operation, context);

export function createHerdModule({ database }: Deps): HerdModule {
  const readHerd = new ReadHerd(database);
  return {
    router: Router(),
    operations: {
      registerAnimal: handler(new RegisterAnimal(database)),
      updateAnimal: handler(new UpdateAnimal(database)),
      registerExit: handler(new RegisterExit(database)),
      undoExit: handler(new UndoExit(database)),
      registerInsemination: handler(new RegisterInsemination(database)),
      registerPregnancy: handler(new RegisterPregnancy(database)),
      registerPregnancyLoss: handler(new RegisterPregnancyLoss(database)),
      registerCalving: handler(new RegisterCalving(database)),
      registerWeaning: handler(new RegisterWeaning(database)),
      correctEventDate: handler(new CorrectEventDate(database)),
      correctInseminationFather: handler(new CorrectInseminationFather(database)),
      registerPhoto: handler(new RegisterPhoto(database)),
      setCoverPhoto: handler(new SetCoverPhoto(database)),
      registerNote: handler(new RegisterNote(database)),
      updateNote: handler(new UpdateNote(database)),
      voidRecord: handler(new VoidRecord(database)),
    },
    readHerd: (farmId) => readHerd.execute(farmId),
  };
}
